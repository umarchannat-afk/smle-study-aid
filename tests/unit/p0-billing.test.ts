import test from "node:test";
import assert from "node:assert/strict";

test("mock billing never grants plans in production unless explicitly allowed", async () => {
  const env = process.env as Record<string, string | undefined>;
  const prev = { NODE_ENV: env.NODE_ENV, ALLOW: env.ALLOW_MOCK_BILLING, BP: env.BILLING_PROVIDER };
  const { provider, mockBillingAllowed } = await import("../../src/lib/billing");
  try {
    delete env.BILLING_PROVIDER; delete env.ALLOW_MOCK_BILLING;
    env.NODE_ENV = "production";
    assert.equal(mockBillingAllowed(), false);
    const r = await provider().checkout("u-x", "advanced");
    assert.equal(r.ok, false);
    assert.equal((r as { status: number }).status, 503);
    env.ALLOW_MOCK_BILLING = "true";
    assert.equal(mockBillingAllowed(), false, "a plain 'true' is not enough in production");
    env.ALLOW_MOCK_BILLING = "grant-free-demo-plans-on-this-server";
    assert.equal(mockBillingAllowed(), true);
    env.NODE_ENV = "development"; delete env.ALLOW_MOCK_BILLING;
    assert.equal(mockBillingAllowed(), true);
  } finally {
    env.NODE_ENV = prev.NODE_ENV; env.ALLOW_MOCK_BILLING = prev.ALLOW; env.BILLING_PROVIDER = prev.BP;
    if (prev.ALLOW === undefined) delete env.ALLOW_MOCK_BILLING;
    if (prev.BP === undefined) delete env.BILLING_PROVIDER;
  }
});
