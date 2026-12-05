import { describe, expect, it } from "vitest";
import {
  agentCardVisible,
  entryPersonName,
  isRefusal,
  parseAgentAccess,
  relativeTime,
  shortDate,
  toolLabel,
  type AgentAccessInfo,
  type AuditEntry,
} from "./rules";

const info = (over: Partial<AgentAccessInfo> = {}): AgentAccessInfo => ({
  allowed: true,
  reason: null,
  switchOn: true,
  preview: false,
  ...over,
});

describe("who sees the AI agents card", () => {
  it("needs the hosted data source", () => {
    expect(agentCardVisible("local", info(), true)).toBe(false);
    expect(agentCardVisible("supabase", info(), true)).toBe(true);
  });

  it("needs the database to allow it (team switch on, or an app admin's preview)", () => {
    expect(agentCardVisible("supabase", info({ switchOn: true, allowed: true }), true)).toBe(true);
    expect(
      agentCardVisible("supabase", info({ switchOn: false, preview: true, allowed: true }), true),
    ).toBe(true);
    for (const reason of ["switched_off", "not_registered", "no_person"]) {
      expect(
        agentCardVisible("supabase", info({ allowed: false, reason, switchOn: false }), true),
      ).toBe(false);
    }
  });

  it("is hidden when the feature is off for the viewer, whatever the database says", () => {
    // a leader who is also an app admin: the server still previews it, the app follows the switch
    const preview = info({ switchOn: false, preview: true, allowed: true });
    expect(agentCardVisible("supabase", preview, false)).toBe(false);
    expect(agentCardVisible("supabase", info(), false)).toBe(false);
    expect(agentCardVisible("supabase", preview, true)).toBe(true);
  });

  it("shows nothing while the answer is unknown", () => {
    expect(agentCardVisible("supabase", null, true)).toBe(false);
  });

  it("reads my_agent_access() and treats anything unexpected as not allowed", () => {
    expect(
      parseAgentAccess({
        allowed: true,
        reason: null,
        message: null,
        switch_on: false,
        preview: true,
      }),
    ).toEqual({ allowed: true, reason: null, switchOn: false, preview: true });
    expect(
      parseAgentAccess({ allowed: false, reason: "not_registered", switch_on: true }).allowed,
    ).toBe(false);
    expect(parseAgentAccess(null).allowed).toBe(false);
    expect(parseAgentAccess({ allowed: "yes" }).allowed).toBe(false);
  });
});

describe("activity entries", () => {
  it("names the known tools in plain words and shows unknown ones as they are", () => {
    expect(toolLabel("add_prospect")).toBe("Added a prospect");
    expect(toolLabel("update_prospect")).toBe("Changed a prospect");
    expect(toolLabel("list_prospects")).toBe("Listed prospects");
    expect(toolLabel("whoami")).toBe("Checked who it is connected as");
    expect(toolLabel("list_upcoming_events")).toBe("Listed upcoming events");
    expect(toolLabel("export_events_ics")).toBe("Exported events");
    expect(toolLabel("set_event_answer")).toBe("Answered an event");
    expect(toolLabel("list_team")).toBe("Listed the team");
    expect(toolLabel("list_customers")).toBe("Listed customers");
    expect(toolLabel("get_person")).toBe("Looked up a person");
    expect(toolLabel("update_my_profile")).toBe("Changed own profile");
    expect(toolLabel("log_learning")).toBe("Logged learning");
    expect(toolLabel("list_learning")).toBe("Listed learning");
    expect(toolLabel("list_cards")).toBe("Listed cards");
    expect(toolLabel("get_card")).toBe("Looked up a card");
    expect(toolLabel("list_card_tasks")).toBe("Listed card tasks");
    expect(toolLabel("add_card_task")).toBe("Added a card task");
    expect(toolLabel("update_card_task")).toBe("Changed a card task");
    expect(toolLabel("complete_card_task")).toBe("Ticked a card task");
    expect(toolLabel("add_card_note")).toBe("Added a card note");
    expect(toolLabel("list_pipeline_columns")).toBe("Listed pipeline columns");
    expect(toolLabel("move_pipeline_card")).toBe("Moved a pipeline card");
    expect(toolLabel("add_customer")).toBe("Added a customer");
    expect(toolLabel("update_customer")).toBe("Changed a customer");
    expect(toolLabel("log_check_in")).toBe("Logged a check-in");
    expect(toolLabel("list_check_ins")).toBe("Listed check-ins");
    expect(toolLabel("send_carrier_pigeon")).toBe("send_carrier_pigeon");
    // A name that is an Object.prototype key is not "known".
    expect(toolLabel("constructor")).toBe("constructor");
    expect(toolLabel("toString")).toBe("toString");
  });

  const entry = (over: Partial<AuditEntry>): AuditEntry => ({
    id: 1,
    tool: "add_prospect",
    result: "created x",
    at: "2026-11-14T12:00:00Z",
    argsName: null,
    newName: null,
    oldName: null,
    ...over,
  });

  it("shows a looked-up person's name from the audit row, and nothing for a refused lookup", () => {
    expect(entryPersonName(entry({ tool: "get_person", newName: "Bea Ibo" }))).toBe("Bea Ibo");
    expect(entryPersonName(entry({ tool: "add_customer", newName: "Cora Buyer" }))).toBe(
      "Cora Buyer",
    );
    expect(entryPersonName(entry({ tool: "log_check_in", newName: "Pat Prospect" }))).toBe(
      "Pat Prospect",
    );
    expect(entryPersonName(entry({ tool: "get_person", newName: "  " }))).toBeNull();
    // a refused lookup carries no new values; the id it sent is not a name
    expect(entryPersonName(entry({ tool: "get_person", argsName: "agxx" }))).toBeNull();
    expect(entryPersonName(entry({ tool: "log_check_in", argsName: "agxx" }))).toBeNull();
    for (const tool of [
      "list_team",
      "list_customers",
      "update_my_profile",
      "log_learning",
      "list_pipeline_columns",
      "list_check_ins",
    ])
      expect(entryPersonName(entry({ tool, newName: "Not Shown" })), tool).toBeNull();
  });

  it("shows a prospect's or customer's name for prospect and customer updates", () => {
    expect(entryPersonName(entry({ newName: "Zed Added", argsName: "zed" }))).toBe("Zed Added");
    expect(entryPersonName(entry({ argsName: "Sent Name" }))).toBe("Sent Name");
    expect(
      entryPersonName(entry({ tool: "update_prospect", oldName: "Old", newName: "New" })),
    ).toBe("New");
    expect(entryPersonName(entry({ tool: "update_prospect", oldName: "Old" }))).toBe("Old");
    expect(
      entryPersonName(entry({ tool: "update_customer", oldName: "Cora Old", newName: "Cora New" })),
    ).toBe("Cora New");
    expect(entryPersonName(entry({ tool: "update_customer", oldName: "Cora Old" }))).toBe(
      "Cora Old",
    );
    // A refused change to someone outside the person's view has no name to show.
    expect(entryPersonName(entry({ tool: "update_prospect", argsName: "ignored" }))).toBeNull();
    expect(entryPersonName(entry({ tool: "update_customer", argsName: "ignored" }))).toBeNull();
    expect(entryPersonName(entry({ tool: "list_prospects", newName: "No" }))).toBeNull();
    expect(entryPersonName(entry({ newName: "  ", argsName: null }))).toBeNull();
  });

  it("shows the card's person for the card tools, and nothing for the listing tools", () => {
    for (const tool of [
      "get_card",
      "add_card_task",
      "update_card_task",
      "complete_card_task",
      "add_card_note",
      "move_pipeline_card",
    ])
      expect(entryPersonName(entry({ tool, newName: "Pat Card" })), tool).toBe("Pat Card");
    expect(entryPersonName(entry({ tool: "update_card_task", oldName: "Old Card" }))).toBe(
      "Old Card",
    );
    // a refused call carries no stored values; the argument it sent is an id, not a name
    expect(entryPersonName(entry({ tool: "add_card_task", argsName: "p1" }))).toBeNull();
    for (const tool of ["list_cards", "list_card_tasks"])
      expect(entryPersonName(entry({ tool, newName: "Not Shown" })), tool).toBeNull();
  });

  it("marks refused and failed calls", () => {
    expect(isRefusal("refused: no such prospect among the visible ones")).toBe(true);
    expect(isRefusal("failed: the request could not be completed")).toBe(true);
    expect(isRefusal("created 123")).toBe(false);
    expect(isRefusal("3 rows")).toBe(false);
    expect(isRefusal("")).toBe(false);
  });
});

describe("dates", () => {
  const now = Date.parse("2026-11-14T18:00:00Z");
  it("reads a time as 'just now', minutes, hours, days, then the date", () => {
    expect(relativeTime("2026-11-14T17:59:40Z", now)).toBe("just now");
    expect(relativeTime("2026-11-14T17:59:00Z", now)).toBe("1 minute ago");
    expect(relativeTime("2026-11-14T17:15:00Z", now)).toBe("45 minutes ago");
    expect(relativeTime("2026-11-14T16:00:00Z", now)).toBe("2 hours ago");
    expect(relativeTime("2026-11-12T17:00:00Z", now)).toBe("2 days ago");
    expect(relativeTime("2026-10-01T12:00:00Z", now)).toBe("Oct 1");
    expect(relativeTime("nonsense", now)).toBe("");
  });

  it("adds the year only when it is not this year", () => {
    expect(shortDate("2026-11-03T12:00:00Z", now)).toBe("Nov 3");
    expect(shortDate("2025-11-03T12:00:00Z", now)).toBe("Nov 3, 2025");
  });
});
