import { describe, expect, test } from "bun:test";
import { withDefaults } from "../src/shared/settings";

describe("settings from earlier versions", () => {
  test("retired manuscript settings and group are dropped, the rest kept", () => {
    const old = { mode: "block", groups: { personal: false, manuscripts: true }, manuscriptRedact: "whole", manuscriptAutoRedact: true } as never;
    const s = withDefaults(old) as unknown as Record<string, unknown> & { groups: Record<string, boolean>; mode: string };
    expect(s.mode).toBe("block");
    expect(s.groups.personal).toBe(false);
    expect(s.groups.financial).toBe(true);
    expect("manuscripts" in s.groups).toBe(false);
    expect("manuscriptRedact" in s).toBe(false);
    expect("manuscriptAutoRedact" in s).toBe(false);
  });
});
