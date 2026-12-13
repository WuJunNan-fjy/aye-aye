package com.aye.server.metrics;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * 采样输出解析：按前缀取值，缺项就是 null，三项核心指标全空视为「这次没采到」。
 */
class HostMetricsSamplerTest {

    @Test
    @DisplayName("完整 Linux 采样输出：CPU 增量、内存占比、负载、运行时长、系统")
    void parsesFullLinuxOutput() {
        HostMetricsSampler.Parsed parsed = HostMetricsSampler.parse(String.join("\n",
                "AYE_CPU 1000 900 2000 1700",
                "AYE_MEM 16000000 8000000",
                "AYE_LOAD 0.52 0.41 0.30 1/234 5678",
                "AYE_UP 123456.78",
                "AYE_OS Ubuntu 24.04.1 LTS"));

        assertEquals(20.0, parsed.cpu());
        assertEquals(50.0, parsed.mem());
        assertEquals(0.52, parsed.load1());
        assertEquals(0.41, parsed.load5());
        assertEquals(0.30, parsed.load15());
        assertEquals(123_456L, parsed.uptimeSec());
        assertEquals("Ubuntu 24.04.1 LTS", parsed.os());
        assertEquals(16_000_000L * 1024, parsed.memTotal());
    }

    @Test
    @DisplayName("CRLF 换行与空字段都能解析；CPU 两次读数没变化时不给值")
    void handlesCrlfAndMissingFields() {
        HostMetricsSampler.Parsed parsed = HostMetricsSampler.parse(
                "AYE_CPU 1000 900 1000 900\r\nAYE_MEM  \r\nAYE_LOAD 1.00 0.50 0.25\r\nAYE_UP \r\nAYE_OS \r\n");

        assertNull(parsed.cpu(), "两次读数相同算不出使用率");
        assertNull(parsed.mem());
        assertNull(parsed.uptimeSec());
        assertNull(parsed.os());
        assertEquals(1.00, parsed.load1());
    }

    @Test
    @DisplayName("没有 /proc 的主机：只回系统名时视为没采到，不写空样本")
    void nonLinuxOutputYieldsNothing() {
        assertNull(HostMetricsSampler.parse("AYE_CPU \nAYE_MEM \nAYE_LOAD \nAYE_UP \nAYE_OS Darwin 24.1.0"));
        assertNull(HostMetricsSampler.parse(""));
        assertNull(HostMetricsSampler.parse(null));
    }

    @Test
    @DisplayName("内存占比限制在 0~100 并保留一位小数")
    void memoryPercentIsClampedAndRounded() {
        assertEquals(100.0, HostMetricsSampler.parse("AYE_MEM 1000 0").mem());
        assertEquals(0.0, HostMetricsSampler.parse("AYE_MEM 1000 2000").mem());
        assertEquals(33.3, HostMetricsSampler.parse("AYE_MEM 3000 2000").mem());
    }
}
