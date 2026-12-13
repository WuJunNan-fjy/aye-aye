package com.aye.ai.permission;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.aye.ai.tool.Tool;
import com.aye.ai.tool.ToolContext;
import com.aye.ai.util.Json;

import java.util.List;

/**
 * 审批简报：把一次待确认的工具调用翻译成「影响 / 范围 / 撤销」三行事实。
 *
 * <p>只陈述能从工具类别、命令文本、受影响路径与工具自身声明推出来的东西：
 * <ul>
 *   <li>影响：取自工具类别；命令可证只读时一律按只读表述。</li>
 *   <li>范围：主机标识（参数里的 host_key）+ 工具申报的受影响路径；只有命令没有路径时写「整台主机」。</li>
 *   <li>撤销：仅当工具自己声明了确定的反向动作（{@link Tool#resolveUndoText}）时给出，
 *       否则为 null，由前端显示「不可还原」。</li>
 * </ul>
 * 推不出来就不编造：工具缺失或未申报类别时整份简报为 null，调用方不下发该字段。
 */
public record ApprovalBrief(String impact, String scope, String undo) {

    /** 路径最多列 3 个，其余折叠成「等 N 处」。 */
    private static final int MAX_PATHS = 3;

    /**
     * 从工具定义与本次参数推出简报；工具不存在或未申报类别时返回 null。
     * 任何一项推导抛异常都按「没有」处理，不影响审批主流程。
     */
    public static ApprovalBrief of(Tool def, JsonNode input, ToolContext ctx) {
        if (def == null || def.category() == null) return null;
        String command = safeText(() -> def.resolveCommandText(input));
        List<String> declared = safePaths(() -> def.resolveAffectedPaths(input, ctx));
        List<String> paths = declared.isEmpty() ? inputPaths(input) : declared;
        boolean readOnly = def.category() == ToolCategory.READ
                || (command != null && !command.isBlank()
                    && ReadOnlyCommandClassifier.isProvablyReadOnly(command));
        return new ApprovalBrief(
                impactOf(def, input, readOnly, paths),
                scopeOf(input, paths, command),
                undoOf(def, input));
    }

    /** 工具自己声明的影响优先；没声明就按类别兜底。 */
    private static String impactOf(Tool def, JsonNode input, boolean readOnly, List<String> paths) {
        try {
            String declared = def.resolveImpactText(input);
            if (declared != null && !declared.isBlank()) return declared;
        } catch (Exception ignored) {
            // 工具申报失败就按类别兜底
        }
        if (readOnly) return "只读，不会改动任何内容";
        return switch (def.category()) {
            case WRITE -> paths.isEmpty()
                    ? "改写文件，原有内容会被覆盖"
                    : "改写 " + joinPaths(paths) + "，原有内容会被覆盖";
            case EXECUTE -> "执行命令，可能改动主机状态";
            case DESTRUCTIVE -> "破坏性操作，可能无法恢复";
            case READ -> "只读，不会改动任何内容";
        };
    }

    private static String scopeOf(JsonNode input, List<String> paths, String command) {
        String host = hostOf(input);
        String target;
        if (!paths.isEmpty()) {
            target = joinPaths(paths);
        } else if (command != null && !command.isBlank()) {
            target = "整台主机";
        } else {
            target = null;
        }
        return target == null ? host : host + " · " + target;
    }

    private static String undoOf(Tool def, JsonNode input) {
        try {
            String text = def.resolveUndoText(input);
            return text == null || text.isBlank() ? null : text;
        } catch (Exception e) {
            return null;
        }
    }

    /** 参数里的主机标识（host_key，兼容 hostKey 写法）；没有则按本机表述。 */
    private static String hostOf(JsonNode input) {
        if (input == null || !input.isObject()) return "本机";
        JsonNode v = input.get("host_key");
        if (v == null || v.isNull()) v = input.get("hostKey");
        String text = v == null || v.isNull() ? null : v.asText(null);
        return text == null || text.isBlank() ? "本机" : text;
    }

    /**
     * 工具没申报受影响路径时，退回参数里的目标路径字段（口径与前端 targetPathOf 一致）：
     * dir + filename 拼成完整路径，其次 new_path / path / appDir。
     */
    private static List<String> inputPaths(JsonNode input) {
        if (input == null || !input.isObject()) return List.of();
        String dir = textField(input, "dir");
        String filename = textField(input, "filename");
        if (dir != null && filename != null) {
            return List.of(dir.replaceAll("/+$", "") + "/" + filename);
        }
        String remoteDir = textField(input, "remoteDir");
        if (remoteDir != null) {
            return List.of(filename == null
                    ? remoteDir : remoteDir.replaceAll("/+$", "") + "/" + filename);
        }
        for (String field : new String[]{"new_path", "path", "appDir"}) {
            String value = textField(input, field);
            if (value != null) return List.of(value);
        }
        return List.of();
    }

    private static String textField(JsonNode input, String field) {
        JsonNode v = input.get(field);
        if (v == null || !v.isTextual()) return null;
        String text = v.asText().trim();
        return text.isEmpty() ? null : text;
    }

    private static String joinPaths(List<String> paths) {
        if (paths.size() <= MAX_PATHS) return String.join("、", paths);
        return String.join("、", paths.subList(0, MAX_PATHS)) + " 等 " + paths.size() + " 处";
    }

    private static String safeText(java.util.function.Supplier<String> supplier) {
        try {
            return supplier.get();
        } catch (Exception e) {
            return null;
        }
    }

    private static List<String> safePaths(java.util.function.Supplier<List<String>> supplier) {
        try {
            List<String> paths = supplier.get();
            if (paths == null || paths.isEmpty()) return List.of();
            return paths.stream().filter(p -> p != null && !p.isBlank()).distinct().toList();
        } catch (Exception e) {
            return List.of();
        }
    }

    /** wire 格式：{impact, scope, undo}；undo 为空时写 null。 */
    public ObjectNode toNode() {
        ObjectNode n = Json.object();
        n.put("impact", impact == null ? "" : impact);
        n.put("scope", scope == null ? "" : scope);
        if (undo == null) n.putNull("undo");
        else n.put("undo", undo);
        return n;
    }

    /** 解析 wire 格式；缺 impact/scope 或不是对象时返回 null（等价于「后端没给」）。 */
    public static ApprovalBrief fromNode(JsonNode n) {
        if (n == null || !n.isObject()) return null;
        JsonNode impact = n.get("impact");
        JsonNode scope = n.get("scope");
        if (impact == null || !impact.isTextual() || scope == null || !scope.isTextual()) return null;
        JsonNode undo = n.get("undo");
        return new ApprovalBrief(impact.asText(), scope.asText(),
                undo == null || undo.isNull() ? null : undo.asText());
    }
}
