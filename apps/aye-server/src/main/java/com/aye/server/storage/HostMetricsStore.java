package com.aye.server.storage;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 主机指标存储（SQLite 的 {@code host_metrics} / {@code host_metrics_meta} 表）。
 *
 * <p>样本只来自对已连接主机的真实采样：没有采到的主机在这里就是没有记录，
 * 读接口不补默认值、不编造。字段命名对齐前端 {@code hostMetricsApi.ts}。
 */
public final class HostMetricsStore {

    /** 列表卡片小走势线取最近多少个 CPU 样本。 */
    private static final int SPARK_POINTS = 20;

    /** 一次采样结果（内存态，字段可空）。 */
    public record Sample(long hostId, long ts, Double cpu, Double mem,
                         Double load1, Double load5, Double load15,
                         String os, Long uptimeSec, Long memTotal) {}

    private final Database db;

    public HostMetricsStore(Database db) {
        this.db = db;
    }

    /** 落一条样本（同主机同毫秒覆盖）。 */
    public void insert(long hostId, long ts, Double cpu, Double mem,
                       Double load1, Double load5, Double load15) {
        db.update("""
                        INSERT OR REPLACE INTO host_metrics
                          (host_id, ts_ms, cpu, mem, load1, load5, load15)
                        VALUES (?, ?, ?, ?, ?, ?, ?)""",
                hostId, ts, cpu, mem, load1, load5, load15);
    }

    /** 更新主机的慢变信息；本次没采到的字段保留上一次的事实。 */
    public void upsertMeta(long hostId, String os, Long uptimeSec, Long memTotal, long updatedMs) {
        Map<String, Object> previous = meta(hostId);
        db.update("""
                        INSERT OR REPLACE INTO host_metrics_meta
                          (host_id, os, uptime_sec, mem_total, updated_ms)
                        VALUES (?, ?, ?, ?, ?)""",
                hostId,
                os != null ? os : (previous == null ? null : previous.get("os")),
                uptimeSec != null ? uptimeSec : (previous == null ? null : previous.get("uptime_sec")),
                memTotal != null ? memTotal : (previous == null ? null : previous.get("mem_total")),
                updatedMs);
    }

    /** 各主机最近一次采样（含慢变信息与 CPU 走势）；没有任何样本的主机不出现。 */
    public List<Map<String, Object>> summary() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : db.query(
                "SELECT host_id, MAX(ts_ms) AS ts FROM host_metrics GROUP BY host_id ORDER BY host_id ASC")) {
            Map<String, Object> latest = latest(num(row.get("host_id")));
            if (latest != null) out.add(latest);
        }
        return out;
    }

    /** 某主机最近一次采样；没有样本返回 null。 */
    public Map<String, Object> latest(long hostId) {
        List<Map<String, Object>> rows = db.query("""
                        SELECT ts_ms, cpu, mem, load1, load5, load15
                        FROM host_metrics WHERE host_id = ? ORDER BY ts_ms DESC LIMIT 1""",
                hostId);
        if (rows.isEmpty()) return null;
        return view(hostId, rows.get(0), meta(hostId), spark(hostId));
    }

    /** 某主机在 [fromMs, toMs] 内的样本，按时间升序。 */
    public List<Map<String, Object>> series(long hostId, long fromMs, long toMs, int limit) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : db.query("""
                        SELECT ts_ms, cpu, mem, load1, load5, load15 FROM host_metrics
                        WHERE host_id = ? AND ts_ms >= ? AND ts_ms <= ?
                        ORDER BY ts_ms ASC LIMIT ?""",
                hostId, fromMs, toMs, limit)) {
            Map<String, Object> sample = new LinkedHashMap<>();
            sample.put("ts", num(row.get("ts_ms")));
            sample.put("cpu", dbl(row.get("cpu")));
            sample.put("mem", dbl(row.get("mem")));
            sample.put("load1", dbl(row.get("load1")));
            sample.put("load5", dbl(row.get("load5")));
            sample.put("load15", dbl(row.get("load15")));
            out.add(sample);
        }
        return out;
    }

    /** 清掉早于 beforeMs 的样本（保留窗口外的数据没有读取方）。 */
    public void prune(long beforeMs) {
        db.update("DELETE FROM host_metrics WHERE ts_ms < ?", beforeMs);
    }

    private Map<String, Object> meta(long hostId) {
        List<Map<String, Object>> rows = db.query(
                "SELECT os, uptime_sec, mem_total FROM host_metrics_meta WHERE host_id = ?", hostId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    /** 最近若干个 CPU 样本，由旧到新。 */
    private List<Double> spark(long hostId) {
        List<Map<String, Object>> rows = db.query("""
                        SELECT cpu FROM host_metrics
                        WHERE host_id = ? AND cpu IS NOT NULL
                        ORDER BY ts_ms DESC LIMIT ?""",
                hostId, SPARK_POINTS);
        List<Double> out = new ArrayList<>(rows.size());
        for (int i = rows.size() - 1; i >= 0; i--) {
            out.add(dbl(rows.get(i).get("cpu")));
        }
        return out;
    }

    private static Map<String, Object> view(long hostId, Map<String, Object> sample,
                                            Map<String, Object> meta, List<Double> spark) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("hostId", hostId);
        m.put("ts", num(sample.get("ts_ms")));
        m.put("cpu", dbl(sample.get("cpu")));
        m.put("mem", dbl(sample.get("mem")));
        m.put("load1", dbl(sample.get("load1")));
        m.put("load5", dbl(sample.get("load5")));
        m.put("load15", dbl(sample.get("load15")));
        m.put("os", meta == null ? null : text(meta.get("os")));
        m.put("uptimeSec", meta == null ? null : numOrNull(meta.get("uptime_sec")));
        m.put("memTotal", meta == null ? null : numOrNull(meta.get("mem_total")));
        m.put("spark", spark);
        return m;
    }

    private static String text(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    private static long num(Object o) {
        Object v = numOrNull(o);
        return v == null ? 0L : (Long) v;
    }

    private static Long numOrNull(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(o.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Double dbl(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.doubleValue();
        try {
            return Double.parseDouble(o.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
