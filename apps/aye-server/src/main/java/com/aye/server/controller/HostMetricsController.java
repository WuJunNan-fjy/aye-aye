package com.aye.server.controller;

import com.aye.server.metrics.HostMetricsSampler;
import com.aye.server.storage.HostMetricsStore;
import com.aye.server.storage.HostStore;
import com.aye.server.web.ApiException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 主机指标接口（对应前端 {@code hostMetricsApi.ts}）。
 *
 * <p>数据只来自对已连接主机的真实采样：未连接的主机没有新样本，接口不补默认值。
 */
@RestController
@RequestMapping("/api/hosts")
public class HostMetricsController {

    /** 样本保留窗口（与采样器的清理窗口一致）：更早的数据已被清掉，查也查不到。 */
    private static final long MAX_RANGE_MS = 7L * 24 * 3600 * 1000;
    private static final long DEFAULT_RANGE_MS = 24L * 3600 * 1000;
    private static final int MAX_SAMPLES = 20_000;

    private final HostMetricsSampler sampler;
    private final HostMetricsStore store;
    private final HostStore hostStore;

    public HostMetricsController(HostMetricsSampler sampler, HostMetricsStore store, HostStore hostStore) {
        this.sampler = sampler;
        this.store = store;
        this.hostStore = hostStore;
    }

    /** 各主机最近一次采样（含系统 / 运行时长 / 内存总量与 CPU 走势）。 */
    @GetMapping("/metrics/summary")
    public Map<String, Object> summary() {
        return Map.of("hosts", store.summary());
    }

    /** 某台主机在 [fromMs, toMs] 内的样本，按时间升序。 */
    @GetMapping("/{id}/metrics")
    public Map<String, Object> series(@PathVariable long id,
                                      @RequestParam(value = "fromMs", required = false) Long fromMs,
                                      @RequestParam(value = "toMs", required = false) Long toMs) {
        requireHost(id);
        long to = toMs != null ? toMs : System.currentTimeMillis();
        long from = fromMs != null ? fromMs : to - DEFAULT_RANGE_MS;
        if (from > to) {
            long swap = from;
            from = to;
            to = swap;
        }
        if (to - from > MAX_RANGE_MS) from = to - MAX_RANGE_MS;
        return Map.of("samples", store.series(id, from, to, MAX_SAMPLES));
    }

    /** 立刻采一次；主机未连接或这次没采到事实时 {@code ok=false}。 */
    @PostMapping("/{id}/metrics/sample")
    public Map<String, Object> sample(@PathVariable long id) {
        requireHost(id);
        HostMetricsStore.Sample sample = sampler.sampleNow(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", sample != null);
        if (sample != null) {
            Map<String, Object> latest = store.latest(id);
            if (latest != null) out.put("sample", latest);
        }
        return out;
    }

    private void requireHost(long id) {
        if (hostStore.findOne(id) == null) {
            throw new ApiException(404, "主机不存在：" + id, "HOST_NOT_FOUND");
        }
    }
}
