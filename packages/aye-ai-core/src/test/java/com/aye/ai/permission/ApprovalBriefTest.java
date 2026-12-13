package com.aye.ai.permission;

import com.fasterxml.jackson.databind.JsonNode;
import com.aye.ai.tool.Tool;
import com.aye.ai.tool.ToolContext;
import com.aye.ai.util.Json;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 审批简报（影响 / 范围 / 撤销）：只陈述能推出来的事实，推不出来就不给。
 */
class ApprovalBriefTest {

    @Test
    @DisplayName("工具自己声明的影响 / 撤销优先，范围取申报路径")
    void declaredImpactUndoAndPathsWin() {
        Tool tool = new StubTool("sftp_mkdir", ToolCategory.WRITE)
                .paths(List.of("/opt/app"))
                .impact("新建目录 /opt/app")
                .undo("删除新建的目录 /opt/app");

        ApprovalBrief brief = ApprovalBrief.of(tool,
                Json.object().put("host_key", "host-a").put("path", "/opt/app"), new ToolContext());

        assertEquals("新建目录 /opt/app", brief.impact());
        assertEquals("host-a · /opt/app", brief.scope());
        assertEquals("删除新建的目录 /opt/app", brief.undo());
    }

    @Test
    @DisplayName("工具没申报路径时退回参数里的目标路径字段（rename 取新路径）")
    void scopeFallsBackToInputPathFields() {
        Tool tool = new StubTool("sftp_rename", ToolCategory.WRITE);

        ApprovalBrief brief = ApprovalBrief.of(tool, Json.object()
                .put("host_key", "host-a")
                .put("path", "/etc/app.conf.bak")
                .put("new_path", "/etc/app.conf"), new ToolContext());

        assertEquals("host-a · /etc/app.conf", brief.scope());
        assertEquals("改写 /etc/app.conf，原有内容会被覆盖", brief.impact());
        assertNull(brief.undo(), "没声明反向动作就是不可还原");
    }

    @Test
    @DisplayName("执行类：命令可证只读按只读表述，否则按会改动表述；范围是整台主机")
    void executeToolReadOnlyVsMutating() {
        Tool readOnlyTool = new StubTool("run_ssh", ToolCategory.EXECUTE).command("ls -la");
        ApprovalBrief readOnly = ApprovalBrief.of(readOnlyTool,
                Json.object().put("host_key", "host-a").put("command", "ls -la"), new ToolContext());
        assertEquals("只读，不会改动任何内容", readOnly.impact());
        assertEquals("host-a · 整台主机", readOnly.scope());

        Tool mutatingTool = new StubTool("run_ssh", ToolCategory.EXECUTE).command("rm -rf /tmp/x");
        ApprovalBrief write = ApprovalBrief.of(mutatingTool,
                Json.object().put("host_key", "host-a").put("command", "rm -rf /tmp/x"), new ToolContext());
        assertEquals("执行命令，可能改动主机状态", write.impact());
        assertEquals("host-a · 整台主机", write.scope());
        assertNull(write.undo());
    }

    @Test
    @DisplayName("没有主机标识的工具按本机表述；工具缺失或未申报类别不给简报")
    void localScopeAndMissingTool() {
        Tool tool = new StubTool("edit_local_file", ToolCategory.WRITE);
        ApprovalBrief brief = ApprovalBrief.of(tool,
                Json.object().put("path", "/work/app.conf"), new ToolContext());
        assertEquals("本机 · /work/app.conf", brief.scope());

        assertNull(ApprovalBrief.of(null, Json.object(), new ToolContext()));
        assertNull(ApprovalBrief.of(new StubTool("ghost", null), Json.object(), new ToolContext()));
    }

    @Test
    @DisplayName("路径超过三个时折叠成「等 N 处」")
    void longPathListIsFolded() {
        Tool tool = new StubTool("multi", ToolCategory.WRITE)
                .paths(List.of("/a", "/b", "/c", "/d", "/e"));

        ApprovalBrief brief = ApprovalBrief.of(tool, Json.object(), new ToolContext());

        assertEquals("本机 · /a、/b、/c 等 5 处", brief.scope());
    }

    @Test
    @DisplayName("wire 往返：undo 为空时写 null；缺 impact / scope 的对象解析为「没给」")
    void wireRoundTrip() {
        ApprovalBrief brief = new ApprovalBrief("执行命令，可能改动主机状态", "host-a · 整台主机", null);
        JsonNode node = brief.toNode();
        assertTrue(node.get("undo").isNull());
        assertEquals(brief, ApprovalBrief.fromNode(node));

        assertNull(ApprovalBrief.fromNode(Json.object().put("impact", "只有影响")));
        assertNull(ApprovalBrief.fromNode(null));
    }

    /** 可配置声明钩子的测试工具。 */
    private static final class StubTool implements Tool {
        private final String name;
        private final ToolCategory category;
        private String command;
        private String impact;
        private String undo;
        private List<String> paths = List.of();

        StubTool(String name, ToolCategory category) {
            this.name = name;
            this.category = category;
        }

        StubTool command(String value) { this.command = value; return this; }

        StubTool impact(String value) { this.impact = value; return this; }

        StubTool undo(String value) { this.undo = value; return this; }

        StubTool paths(List<String> value) { this.paths = value; return this; }

        @Override public String name() { return name; }

        @Override public ToolCategory category() { return category; }

        @Override public String description() { return "测试工具"; }

        @Override public JsonNode inputSchema() { return Json.object().put("type", "object"); }

        @Override public Object execute(JsonNode input, ToolContext ctx) { return "ok"; }

        @Override public String resolveCommandText(JsonNode input) {
            return command != null ? command : input.path("command").asText("");
        }

        @Override public List<String> resolveAffectedPaths(JsonNode input, ToolContext ctx) { return paths; }

        @Override public String resolveImpactText(JsonNode input) { return impact; }

        @Override public String resolveUndoText(JsonNode input) { return undo; }
    }
}
