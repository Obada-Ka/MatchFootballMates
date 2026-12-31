import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";

function formPost(path: string): NextRequest {
  const body = new FormData();
  body.set("callbackUrl", "/en");
  return new NextRequest(`https://club.example${path}`, { method: "POST", body });
}

describe("proxy", () => {
  // On Netlify the proxy runs as an edge function in front of the page; a body it
  // consumes never reaches the server action ("Unexpected end of form").
  it("leaves the request body of a server-action POST unread", async () => {
    const request = formPost("/en/login");
    await proxy(request);
    expect(request.bodyUsed).toBe(false);
    const form = await request.formData();
    expect(form.get("callbackUrl")).toBe("/en");
  });

  it("still forwards the current path to server components", async () => {
    const response = await proxy(new NextRequest("https://club.example/en/matches?page=2"));
    const forwarded = response.headers.get("x-middleware-override-headers") ?? "";
    expect(forwarded.split(",")).toContain("x-mfm-path");
  });

  it("redirects a private route without a session to the login page", async () => {
    const response = await proxy(new NextRequest("https://club.example/en/stats"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://club.example/en/login?callbackUrl=%2Fen%2Fstats");
  });
});
