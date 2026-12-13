package com.aye.server.controller;

import com.aye.server.chat.SessionCommandGrants;
import com.aye.server.chat.SessionCommandGrants.GrantEntry;
import com.aye.server.storage.SessionStore;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 「本会话记住」的命令授权查询与清除。
 *
 * <p>授权只存在于后端内存（会话结束 / 重启即失效），这里按主机聚合：列出这台主机
 * 相关会话里仍然生效的授权，或一次性清掉它们。授权本身不落库，所以这里没有任何持久状态。
 */
@RestController
@RequestMapping("/api/agent")
public class AgentGrantsController {

    private final SessionCommandGrants grants;
    private final SessionStore sessionStore;

    public AgentGrantsController(SessionCommandGrants grants, SessionStore sessionStore) {
        this.grants = grants;
        this.sessionStore = sessionStore;
    }

    /** 这台主机相关会话里仍然生效的授权。 */
    @GetMapping("/grants")
    public Map<String, Object> list(@RequestParam("hostId") long hostId) {
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> session : sessionStore.listSessions()) {
            if (!isHost(session, hostId)) continue;
            String sessionId = String.valueOf(session.get("id"));
            Object title = session.get("title");
            for (GrantEntry entry : grants.list(sessionId)) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("sessionId", entry.sessionId());
                item.put("sessionTitle", title == null ? null : String.valueOf(title));
                item.put("toolName", entry.toolName());
                item.put("summary", entry.summary());
                items.add(item);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", items.size());
        out.put("items", items);
        return out;
    }

    /** 清掉这台主机相关会话的全部授权，返回清掉的条数。 */
    @DeleteMapping("/grants")
    public Map<String, Object> clear(@RequestParam("hostId") long hostId) {
        List<String> sessionIds = new ArrayList<>();
        for (Map<String, Object> session : sessionStore.listSessions()) {
            if (isHost(session, hostId)) sessionIds.add(String.valueOf(session.get("id")));
        }
        return Map.of("cleared", grants.clearAll(sessionIds));
    }

    private static boolean isHost(Map<String, Object> session, long hostId) {
        Object value = session.get("hostId");
        return value instanceof Number n && n.longValue() == hostId;
    }
}
