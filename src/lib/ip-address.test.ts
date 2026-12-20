import { describe, expect, it } from "vitest";
import { isIpAddress } from "./ip-address";

describe("isIpAddress", () => {
  it("aceita IPv4 e IPv6 válidos", () => {
    for (const ip of ["10.0.0.1", "192.168.100.254", "0.0.0.0", "::1", "fe80::1", "2001:db8::8a2e:370:7334", "::ffff:10.0.0.1"]) {
      expect(isIpAddress(ip), ip).toBe(true);
    }
  });

  it("rejeita endereços inválidos", () => {
    for (const ip of ["", "10.0.0", "10.0.0.256", "01.2.3.4", "abc", "srv-01", "1:2:3:4:5:6:7:8:9", "2001:db8::g"]) {
      expect(isIpAddress(ip), ip).toBe(false);
    }
  });
});
