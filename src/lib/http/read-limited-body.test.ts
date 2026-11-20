import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readLimitedBody,
  RequestBodyTooLargeError,
} from "./read-limited-body";

describe("readLimitedBody", () => {
  it("accepts a body exactly at the configured limit", async () => {
    const body = await readLimitedBody(
      new Blob(["1234"]).stream(),
      4,
    );

    assert.equal(new TextDecoder().decode(body), "1234");
  });

  it("rejects a streamed body that exceeds the limit", async () => {
    await assert.rejects(
      readLimitedBody(new Blob(["12345"]).stream(), 4),
      RequestBodyTooLargeError,
    );
  });

  it("returns an empty body when no stream is provided", async () => {
    assert.equal((await readLimitedBody(null, 4)).byteLength, 0);
  });
});
