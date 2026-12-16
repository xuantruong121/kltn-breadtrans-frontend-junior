import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { test } from "node:test";

// vocab.service chỉ cần hai module này; thay bằng bản giả để gọi service thật.
const stubs: Record<string, string> = {
  "../axiosClient": "export default globalThis.__axiosStub;",
  "@/stores/authStore":
    "export const useAuthStore = { getState: () => ({ accessToken: 'token' }) };",
};

// @types/node của repo chưa khai báo registerHooks (có từ Node 22.15).
type Resolved = { url: string; shortCircuit?: boolean };
const { registerHooks } = nodeModule as unknown as {
  registerHooks(hooks: {
    resolve(
      specifier: string,
      context: unknown,
      nextResolve: (specifier: string, context: unknown) => Resolved,
    ): Resolved;
  }): void;
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    const source = stubs[specifier];
    if (source === undefined) return nextResolve(specifier, context);
    return {
      url: `data:text/javascript,${encodeURIComponent(source)}`,
      shortCircuit: true,
    };
  },
});

let savedId: number | null = null;
let failNextWrite = false;
function write(next: number | null) {
  savedId = next;
  if (failNextWrite) {
    failNextWrite = false;
    throw new Error("timeout");
  }
}

(globalThis as Record<string, unknown>).__axiosStub = {
  get: async () => ({ saved: savedId !== null, savedId }),
  post: async () => {
    write(7);
    return { id: 7 };
  },
  delete: async () => {
    write(null);
    return { deleted: true };
  },
};

const { vocabService } = await import("../api/services/vocab.service.ts");

test("lưu từ rồi tra lại thì thấy đã lưu", async () => {
  assert.equal((await vocabService.lookupWord("happening")).saved, false);
  await vocabService.saveWord("happening");
  assert.equal((await vocabService.lookupWord("happening")).saved, true);
});

test("bỏ lưu rồi tra lại thì thấy chưa lưu", async () => {
  assert.equal((await vocabService.lookupWord("happening")).saved, true);
  await vocabService.removeSavedWord(7);
  assert.equal((await vocabService.lookupWord("happening")).saved, false);
});

test("server đã lưu nhưng phản hồi lỗi thì vẫn tra lại từ server", async () => {
  assert.equal((await vocabService.lookupWord("happening")).saved, false);
  failNextWrite = true;
  await assert.rejects(vocabService.saveWord("happening"));
  assert.equal((await vocabService.lookupWord("happening")).saved, true);
});
