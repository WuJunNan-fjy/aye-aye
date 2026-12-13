package com.aye.server.storage;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 主机指标存储：最近样本 + 慢变信息 + 走势；没采到的主机就是没有记录。
 */
class HostMetricsStoreTest {

    @TempDir
    Path tmp;

    private Database db;
    private HostMetricsStore store;

    @BeforeEach
    void setUp() {
        db = new Database(tmp.resolve("data").toString());
        store = new HostMetricsStore(db);
    }

    @AfterEach
    void tearDown() {
        db.close();
    }

    @Test
    @DisplayName("summary：每台主机最近一次采样 + 系统信息 + 由旧到新的 CPU 走势")
    void summaryReturnsLatestSampleWithMetaAndSpark() {
        store.insert(1, 1_000L, 10.0, 20.0, 0.1, 0.2, 0.3);
        store.insert(1, 2_000L, 30.0, 40.0, 0.4, 0.5, 0.6);
        store.upsertMeta(1, "Ubuntu 24.04.1 LTS", 3_600L, 2_048L, 2_000L);

        List<Map<String, Object>> summary = store.summary();

        assertEquals(1, summary.size());
        Map<String, Object> host = summary.get(0);
        assertEquals(1L, number(host.get("hostId")));
        assertEquals(2_000L, number(host.get("ts")));
        assertEquals(30.0, host.get("cpu"));
        assertEquals(40.0, host.get("mem"));
        assertEquals(0.6, host.get("load15"));
        assertEquals("Ubuntu 24.04.1 LTS", host.get("os"));
        assertEquals(3_600L, number(host.get("uptimeSec")));
        assertEquals(2_048L, number(host.get("memTotal")));
        assertEquals(List.of(10.0, 30.0), host.get("spark"));
    }

    @Test
    @DisplayName("没采过样的主机不出现在 summary，latest 返回 null")
    void hostsWithoutSamplesAreAbsent() {
        store.insert(7, 1_000L, 1.0, 2.0, 0.1, 0.1, 0.1);

        assertEquals(1, store.summary().size());
        assertEquals(7L, number(store.summary().get(0).get("hostId")));
        assertNull(store.latest(8));
    }

    @Test
    @DisplayName("series：按时间升序，只含区间内样本")
    void seriesIsAscendingAndRangeBounded() {
        store.insert(1, 1_000L, 1.0, null, null, null, null);
        store.insert(1, 2_000L, 2.0, null, null, null, null);
        store.insert(1, 3_000L, 3.0, null, null, null, null);

        List<Map<String, Object>> samples = store.series(1, 1_500L, 3_000L, 100);

        assertEquals(List.of(2_000L, 3_000L), samples.stream().map(s -> number(s.get("ts"))).toList());
        assertEquals(2.0, samples.get(0).get("cpu"));
        assertNull(samples.get(0).get("mem"));
    }

    @Test
    @DisplayName("prune 清掉过期样本；慢变信息没采到时保留上一次的事实")
    void pruneDropsOldSamplesAndMetaKeepsLastKnownFacts() {
        store.insert(1, 1_000L, 1.0, 2.0, 0.1, 0.1, 0.1);
        store.insert(1, 5_000L, 2.0, 3.0, 0.2, 0.2, 0.2);
        store.upsertMeta(1, "Debian 12", 100L, 512L, 1_000L);
        store.upsertMeta(1, null, 200L, null, 5_000L);

        store.prune(2_000L);

        List<Map<String, Object>> samples = store.series(1, 0L, 10_000L, 100);
        assertEquals(1, samples.size());
        assertEquals(5_000L, number(samples.get(0).get("ts")));

        Map<String, Object> latest = store.latest(1);
        assertEquals("Debian 12", latest.get("os"));
        assertEquals(200L, number(latest.get("uptimeSec")));
        assertEquals(512L, number(latest.get("memTotal")));
        assertEquals(List.of(2.0), latest.get("spark"));
    }

    @Test
    @DisplayName("走势最多取最近 20 个 CPU 样本")
    void sparkIsCappedAtTwentyPoints() {
        for (int i = 1; i <= 25; i++) {
            store.insert(1, i * 1_000L, (double) i, 1.0, 0.1, 0.1, 0.1);
        }

        @SuppressWarnings("unchecked")
        List<Double> spark = (List<Double>) store.latest(1).get("spark");

        assertEquals(20, spark.size());
        assertEquals(6.0, spark.get(0));
        assertEquals(25.0, spark.get(19));
        assertTrue(store.series(1, 0L, 100_000L, 100).size() == 25);
    }

    private static long number(Object value) {
        assertTrue(value instanceof Number, "应为数值，实际是 " + value);
        return ((Number) value).longValue();
    }
}
