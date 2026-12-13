package com.aye.server.metrics;

import com.aye.server.ssh.SshSessionManager;
import com.aye.server.storage.HostMetricsStore;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 主机指标采样器：只对「已连接」的主机定时采一次 CPU / 内存 / 负载 / 系统 / 运行时长。
 *
 * <p>采样复用已有的 SSH 会话（每台主机一条 exec 通道，命令内自取两次 /proc/stat 算 CPU 增量），
 * 不建立任何新连接，也不碰终端 / SFTP 通道。没连上的主机不采，列表里展示的是它最后一次采样的事实。
 *
 * <p>非 Linux 主机（没有 /proc）采不到任何事实时直接放弃本次采样，不写空样本。
 */
public final class HostMetricsSampler {

    private static final System.Logger LOG = System.getLogger(HostMetricsSampler.class.getName());

    /** 定时采样间隔：详情页曲线每分钟刷新一次，采样同频即可。 */
    private static final long INTERVAL_MS = 60_000L;
    /** 样本保留窗口：超过 7 天的样本没有读取方。 */
    private static final long RETENTION_MS = 7L * 24 * 3600 * 1000;
    private static final int EXEC_TIMEOUT_SEC = 15;
    private static final int WORKERS = 4;

    /**
     * 一次采样命令（POSIX sh）：两次读 /proc/stat 算 CPU 使用率增量，读 /proc/meminfo、
     * /proc/loadavg、/proc/uptime 与 /etc/os-release。各项都带前缀，解析时按前缀取值，
     * 缺项（没有 /proc 的主机）就是空。
     */
    private static final String SAMPLE_COMMAND =
            "c1=$(awk '/^cpu /{print $2+$3+$4+$5+$6+$7+$8, $5+$6}' /proc/stat 2>/dev/null); "
            + "sleep 1; "
            + "c2=$(awk '/^cpu /{print $2+$3+$4+$5+$6+$7+$8, $5+$6}' /proc/stat 2>/dev/null); "
            + "echo \"AYE_CPU $c1 $c2\"; "
            + "echo \"AYE_MEM $(awk '/^MemTotal:/{t=$2} /^MemAvailable:/{a=$2;h=1} /^MemFree:/{f=$2} "
            + "/^Buffers:/{b=$2} /^Cached:/{c=$2} END{if(!h)a=f+b+c; print t+0, a+0}' /proc/meminfo 2>/dev/null)\"; "
            + "echo \"AYE_LOAD $(cat /proc/loadavg 2>/dev/null)\"; "
            + "echo \"AYE_UP $(cut -d' ' -f1 /proc/uptime 2>/dev/null)\"; "
            + "echo \"AYE_OS $( (. /etc/os-release 2>/dev/null && printf '%s' \"${PRETTY_NAME:-$(uname -srm)}\") "
            + "|| uname -srm 2>/dev/null)\"";

    private final SshSessionManager ssh;
    private final HostMetricsStore store;
    private final ScheduledExecutorService scheduler;
    private final ExecutorService workers;
    private final AtomicBoolean running = new AtomicBoolean();
    private static final AtomicInteger THREAD_SEQ = new AtomicInteger();

    public HostMetricsSampler(SshSessionManager ssh, HostMetricsStore store) {
        this.ssh = ssh;
        this.store = store;
        this.scheduler = Executors.newSingleThreadScheduledExecutor(r -> daemon(r, "aye-metrics"));
        this.workers = Executors.newFixedThreadPool(WORKERS, r -> daemon(r, "aye-metrics-host"));
        scheduler.scheduleWithFixedDelay(this::sampleAll, INTERVAL_MS, INTERVAL_MS, TimeUnit.MILLISECONDS);
    }

    public void shutdown() {
        scheduler.shutdownNow();
        workers.shutdownNow();
    }

    /** 立刻采一次；主机未连接或这次没采到任何事实时返回 null。 */
    public HostMetricsStore.Sample sampleNow(long hostId) {
        String sessionId = ssh.findByHostId(hostId);
        if (sessionId == null) return null;
        return sample(sessionId, hostId);
    }

    /** 一轮定时采样：每台已连接主机各采一次，随后清理过期样本。 */
    private void sampleAll() {
        if (!running.compareAndSet(false, true)) return;
        try {
            Map<Long, String> byHost = new LinkedHashMap<>();
            for (Map<String, Object> active : ssh.listActive()) {
                Object hostId = active.get("hostId");
                if (hostId instanceof Number n) {
                    byHost.putIfAbsent(n.longValue(), String.valueOf(active.get("sessionId")));
                }
            }
            for (Map.Entry<Long, String> entry : byHost.entrySet()) {
                long hostId = entry.getKey();
                String sessionId = entry.getValue();
                workers.submit(() -> sample(sessionId, hostId));
            }
            store.prune(System.currentTimeMillis() - RETENTION_MS);
        } catch (Exception e) {
            LOG.log(System.Logger.Level.WARNING, "主机指标定时采样失败", e);
        } finally {
            running.set(false);
        }
    }

    private HostMetricsStore.Sample sample(String sessionId, long hostId) {
        try {
            SshSessionManager.ExecResult result = ssh.exec(sessionId, SAMPLE_COMMAND, EXEC_TIMEOUT_SEC);
            Parsed parsed = parse(result.stdout());
            if (parsed == null) return null;
            long ts = System.currentTimeMillis();
            store.insert(hostId, ts, parsed.cpu, parsed.mem, parsed.load1, parsed.load5, parsed.load15);
            if (parsed.os != null || parsed.uptimeSec != null || parsed.memTotal != null) {
                store.upsertMeta(hostId, parsed.os, parsed.uptimeSec, parsed.memTotal, ts);
            }
            return new HostMetricsStore.Sample(hostId, ts, parsed.cpu, parsed.mem,
                    parsed.load1, parsed.load5, parsed.load15,
                    parsed.os, parsed.uptimeSec, parsed.memTotal);
        } catch (Exception e) {
            // 采样失败（连接已断 / 命令超时）不影响任何主流程：这台主机本轮没有新样本
            LOG.log(System.Logger.Level.DEBUG, "主机指标采样失败 hostId=" + hostId, e);
            return null;
        }
    }

    /** 解析结果（字段可空：没采到的项就是 null）。 */
    record Parsed(Double cpu, Double mem, Double load1, Double load5, Double load15,
                  String os, Long uptimeSec, Long memTotal) {}

    /** 按前缀解析采样输出；三项核心指标全空视为「没采到」，返回 null。 */
    static Parsed parse(String stdout) {
        if (stdout == null || stdout.isBlank()) return null;
        Double cpu = null;
        Double mem = null;
        Double load1 = null;
        Double load5 = null;
        Double load15 = null;
        Long uptimeSec = null;
        Long memTotal = null;
        String os = null;
        for (String raw : stdout.split("\\r?\\n")) {
            String line = raw.trim();
            if (line.startsWith("AYE_CPU ")) {
                cpu = cpuPercent(line.substring("AYE_CPU ".length()));
            } else if (line.startsWith("AYE_MEM ")) {
                String[] parts = line.substring("AYE_MEM ".length()).trim().split("\\s+");
                if (parts.length >= 2) {
                    Double totalKb = toDouble(parts[0]);
                    Double availKb = toDouble(parts[1]);
                    if (totalKb != null && availKb != null && totalKb > 0) {
                        memTotal = (long) (totalKb * 1024);
                        mem = percent((totalKb - availKb) / totalKb * 100);
                    }
                }
            } else if (line.startsWith("AYE_LOAD ")) {
                String[] parts = line.substring("AYE_LOAD ".length()).trim().split("\\s+");
                if (parts.length >= 3) {
                    load1 = toDouble(parts[0]);
                    load5 = toDouble(parts[1]);
                    load15 = toDouble(parts[2]);
                }
            } else if (line.startsWith("AYE_UP ")) {
                Double seconds = toDouble(line.substring("AYE_UP ".length()).trim().split("\\s+")[0]);
                if (seconds != null) uptimeSec = seconds.longValue();
            } else if (line.startsWith("AYE_OS ")) {
                String text = line.substring("AYE_OS ".length()).trim();
                if (!text.isEmpty()) os = text;
            }
        }
        if (cpu == null && mem == null && load1 == null) return null;
        return new Parsed(cpu, mem, load1, load5, load15, os, uptimeSec, memTotal);
    }

    /** 「总时间 空闲时间 总时间 空闲时间」两次读数 → CPU 使用率百分比。 */
    private static Double cpuPercent(String text) {
        String[] parts = text.trim().split("\\s+");
        if (parts.length < 4) return null;
        Double t1 = toDouble(parts[0]);
        Double i1 = toDouble(parts[1]);
        Double t2 = toDouble(parts[2]);
        Double i2 = toDouble(parts[3]);
        if (t1 == null || i1 == null || t2 == null || i2 == null) return null;
        double total = t2 - t1;
        if (total <= 0) return null;
        return percent((1 - (i2 - i1) / total) * 100);
    }

    private static Double toDouble(String text) {
        try {
            return Double.parseDouble(text);
        } catch (Exception e) {
            return null;
        }
    }

    /** 百分比限到 0~100 并保留一位小数。 */
    private static Double percent(double value) {
        double clamped = Math.max(0, Math.min(100, value));
        return Math.round(clamped * 10) / 10.0;
    }

    private static Thread daemon(Runnable runnable, String prefix) {
        Thread t = new Thread(runnable, prefix + "-" + THREAD_SEQ.incrementAndGet());
        t.setDaemon(true);
        return t;
    }
}
