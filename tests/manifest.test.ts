/*
    Padlock Chrome Extension
    Copyright (C) 2026-2027 Miguel Nischor

    File: tests/manifest.test.ts
    Description: Security regression tests for the extension manifest and its store documentation.
    Author: Miguel Nischor <miguel@nischor.com.br>

    Licensed under the Apache License, Version 2.0 (the "License");
    you may not use this file except in compliance with the License.
    You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

    Unless required by applicable law or agreed to in writing, software
    distributed under the License is distributed on an "AS IS" BASIS,
    WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
    See the License for the specific language governing permissions and
    limitations under the License.
*/
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(path.join(ROOT, "public", "manifest.json"), "utf8"));
/** The store answers are kept out of version control, so a checkout may not have them. */
const STORE_DOCUMENT = path.join(ROOT, "docs", "chrome-web-store.md");

/**
 * Reads the Chrome Web Store answers that justify each permission.
 *
 * @returns The contents of `docs/chrome-web-store.md`.
 */
function storeDocument(): string {
    return readFileSync(STORE_DOCUMENT, "utf8");
}

describe("manifest permissions", () => {
    it("requests exactly the permissions that are justified in the store documentation", () => {
        expect([...manifest.permissions].sort()).toEqual(
            ["activeTab", "alarms", "contextMenus", "offscreen", "scripting", "storage"].sort()
        );
        expect([...manifest.optional_permissions].sort()).toEqual(["clipboardRead", "clipboardWrite"]);
    });

    it.skipIf(!existsSync(STORE_DOCUMENT))("documents every permission in docs/chrome-web-store.md", () => {
        const document = storeDocument();
        for (const permission of [...manifest.permissions, ...manifest.optional_permissions]) {
            expect(document, `no justification for ${permission}`).toContain(`### ${permission}`);
        }
    });

    it("asks for no site access and exposes nothing to web pages", () => {
        for (const key of [
            "host_permissions",
            "optional_host_permissions",
            "content_scripts",
            "externally_connectable",
            "web_accessible_resources",
            "devtools_page",
            "update_url",
        ]) {
            expect(manifest, `${key} must not be declared`).not.toHaveProperty(key);
        }
    });
});

describe("keyboard commands", () => {
    it("declares the shortcut that opens the popup and the one that inserts a password", () => {
        expect(Object.keys(manifest.commands).sort()).toEqual(["_execute_action", "insert-password"]);
    });

    it("suggests different keys for each command, on every platform", () => {
        const keys = Object.values<{ suggested_key: Record<string, string> }>(manifest.commands).flatMap((command) =>
            Object.values(command.suggested_key)
        );
        expect(new Set(keys).size).toBe(keys.length);
        for (const key of keys) expect(key, key).toMatch(/^(Ctrl|Command)\+Shift\+[A-Z]$/);
    });

    it("describes every command with a translated message", () => {
        for (const command of Object.values<{ description: string }>(manifest.commands)) {
            expect(command.description).toMatch(/^__MSG_[A-Za-z0-9_]+__$/);
        }
    });
});

describe("content security policy", () => {
    const policy: string = manifest.content_security_policy.extension_pages;
    const directives = new Map(
        policy.split(";").map((part) => {
            const [name, ...sources] = part.trim().split(/\s+/);
            return [name!, sources] as const;
        })
    );

    it("only runs scripts packaged with the extension", () => {
        expect(directives.get("script-src")).toEqual(["'self'"]);
        expect(policy).not.toMatch(/unsafe-(inline|eval)|\*|https?:/);
    });

    it("blocks plugins, base URL changes, form posts and every network request", () => {
        expect(directives.get("object-src")).toEqual(["'none'"]);
        expect(directives.get("base-uri")).toEqual(["'none'"]);
        expect(directives.get("form-action")).toEqual(["'none'"]);
        expect(directives.get("connect-src")).toEqual(["'none'"]);
    });
});
