// ==============================================================================
// Local tests for the shared external download URL validator.
//
// Run with:  npm run test:download      (node --test)
//
// Written in plain JS so the project's `tsc --noEmit` is unaffected; the module
// under test is TypeScript and Node strips its types natively.
// ==============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  collectDefaultApprovedHosts,
  isPrivateOrInternalHost,
  normalizeApprovedHostEntry,
  validateDownloadUrl,
} from "../lib/download/url-validation.ts";

const CUSTOM_HOST_URL = "https://files.beeejoy-cdn.example/packages/setup.zip";
const CUSTOM_APPROVED = [...collectDefaultApprovedHosts(), "beeejoy-cdn.example"];

describe("accepted external download links", () => {
  test("Up4ever link stays accepted (backward compatibility)", () => {
    const result = validateDownloadUrl("https://www.up-4ever.net/lmod9ucsv9zh");
    assert.equal(result.ok, true);
    assert.equal(result.provider, "up4ever");
    assert.equal(result.url, "https://www.up-4ever.net/lmod9ucsv9zh");
  });

  test("Google Drive share link is accepted and attributed to google_drive", () => {
    const result = validateDownloadUrl(
      "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view?usp=sharing"
    );
    assert.equal(result.ok, true);
    assert.equal(result.provider, "google_drive");
    assert.equal(result.host, "drive.google.com");
  });

  test("Dropbox share link is accepted without configuration", () => {
    const result = validateDownloadUrl(
      "https://www.dropbox.com/scl/fi/abc123xyz/setup.zip?rlkey=keyvalue&dl=1"
    );
    assert.equal(result.ok, true);
    assert.equal(result.host, "www.dropbox.com");
    assert.equal(result.provider, "custom_url");
  });

  test("Pixeldrain link is accepted and attributed to pixeldrain", () => {
    const result = validateDownloadUrl("https://pixeldrain.com/u/9Kp2mQwR");
    assert.equal(result.ok, true);
    assert.equal(result.provider, "pixeldrain");
  });

  test("a custom HTTPS host is accepted once an admin approved it", () => {
    const result = validateDownloadUrl(CUSTOM_HOST_URL, { approvedHosts: CUSTOM_APPROVED });
    assert.equal(result.ok, true);
    assert.equal(result.host, "files.beeejoy-cdn.example");
    assert.equal(result.provider, "custom_url");
  });

  test("approving a host also covers its subdomains", () => {
    const result = validateDownloadUrl("https://eu.cdn.example-software.com/setup.zip", {
      approvedHosts: [...collectDefaultApprovedHosts(), "example-software.com"],
    });
    assert.equal(result.ok, true);
  });
});

describe("rejections", () => {
  test("a custom HTTPS host that nobody approved is rejected with instructions", () => {
    const result = validateDownloadUrl(CUSTOM_HOST_URL);
    assert.equal(result.ok, false);
    assert.equal(result.code, "host_not_approved");
    assert.equal(result.host, "files.beeejoy-cdn.example");
    // The message must explain how to get the host approved.
    assert.match(result.message, /not an approved download host/i);
    assert.match(result.message, /download_approved_hosts/);
    assert.match(result.message, /EXTERNAL_DOWNLOAD_ALLOWED_HOSTS/);
  });

  test("HTTP URLs are rejected as not HTTPS", () => {
    const result = validateDownloadUrl("http://files.example.com/setup.zip");
    assert.equal(result.ok, false);
    assert.equal(result.code, "not_https");
  });

  test("non-HTTP schemes are rejected", () => {
    for (const raw of ["ftp://files.example.com/setup.zip", "javascript:alert(1)", "file:///etc/passwd"]) {
      const result = validateDownloadUrl(raw);
      assert.equal(result.ok, false, `expected rejection for ${raw}`);
      assert.equal(result.code, "not_https");
    }
  });

  test("loopback, private, CGNAT and metadata addresses are rejected", () => {
    const privateTargets = [
      "https://localhost/setup.zip",
      "https://api.localhost/setup.zip",
      "https://127.0.0.1/setup.zip",
      "https://127.1.2.3/setup.zip",
      "https://10.0.0.5/setup.zip",
      "https://172.16.4.9/setup.zip",
      "https://192.168.1.20/setup.zip",
      "https://169.254.169.254/latest/meta-data/",
      "https://100.64.0.7/setup.zip",
      "https://0.0.0.0/setup.zip",
      "https://[::1]/setup.zip",
      "https://[fd00::1]/setup.zip",
      "https://printer.local/setup.zip",
      "https://metadata.google.internal/computeMetadata/v1/",
    ];

    for (const raw of privateTargets) {
      const result = validateDownloadUrl(raw);
      assert.equal(result.ok, false, `expected rejection for ${raw}`);
      assert.equal(result.code, "private_host", `wrong code for ${raw}`);
    }
  });

  test("URLs with embedded credentials are rejected", () => {
    const result = validateDownloadUrl("https://user:secret@files.example.com/setup.zip");
    assert.equal(result.ok, false);
    assert.equal(result.code, "credentials");
  });

  test("malformed URLs and bare origins are rejected", () => {
    assert.equal(validateDownloadUrl("not a url").code, "invalid");
    assert.equal(validateDownloadUrl("https://").code, "invalid");
    assert.equal(validateDownloadUrl("").code, "missing");
    assert.equal(validateDownloadUrl("https://example.com/").code, "no_path");
  });
});

describe("shared SSRF guard (also used on every redirect hop)", () => {
  test("private and internal hosts are blocked", () => {
    for (const host of [
      "localhost",
      "LOCALHOST.",
      "127.0.0.1",
      "10.1.1.1",
      "172.31.0.1",
      "192.168.0.1",
      "169.254.169.254",
      "100.127.255.254",
      "::1",
      "[::ffff:127.0.0.1]",
      "box.internal",
      "0.0.0.0",
    ]) {
      assert.equal(isPrivateOrInternalHost(host), true, `expected ${host} to be blocked`);
    }
  });

  test("public hosts are allowed", () => {
    for (const host of ["drive.google.com", "www.dropbox.com", "pixeldrain.com", "8.8.8.8"]) {
      assert.equal(isPrivateOrInternalHost(host), false, `expected ${host} to be allowed`);
    }
  });
});

describe("admin-managed host normalisation", () => {
  test("accepts hostnames and pasted URLs", () => {
    assert.equal(normalizeApprovedHostEntry("Example.COM"), "example.com");
    assert.equal(normalizeApprovedHostEntry("*.example.com"), "example.com");
    assert.equal(normalizeApprovedHostEntry("https://Files.Example.com/path/setup.zip"), "files.example.com");
  });

  test("rejects values that are not public hostnames", () => {
    for (const value of ["", "   ", "localhost", "https://127.0.0.1/file.zip", "not a host", "10.0.0.1"]) {
      assert.equal(normalizeApprovedHostEntry(value), null, `expected ${value} to be rejected`);
    }
  });

  test("default list includes Up4ever, Google Drive, Dropbox and Pixeldrain", () => {
    const hosts = collectDefaultApprovedHosts();
    for (const host of ["up-4ever.net", "drive.google.com", "dropbox.com", "pixeldrain.com"]) {
      assert.ok(hosts.includes(host), `missing ${host} in ${hosts.join(", ")}`);
    }
  });
});
