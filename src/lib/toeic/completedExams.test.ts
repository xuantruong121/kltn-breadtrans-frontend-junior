import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { completedExamIds } from "./completedExams.ts";

const lr = { id: 1, variantCode: "TOEIC_LR", runtimeId: 10, assessment: null };
const four = { id: 2, variantCode: "TOEIC_4_SKILLS", runtimeId: 10, assessment: { id: 20 } };

describe("completedExamIds", () => {
  it("marks an L&R exam once a full test was submitted", () => {
    const done = completedExamIds([lr, four], [{ exam: { id: 10 }, mode: "FULL_TEST", status: "SUBMITTED" }], []);
    // The 4-skill exam shares the L&R paper but was not sat.
    assert.deepEqual([...done], [1]);
  });

  it("ignores Part practice and unfinished attempts", () => {
    const done = completedExamIds(
      [lr, four],
      [
        { exam: { id: 10 }, mode: "PRACTICE", status: "SUBMITTED" },
        { exam: { id: 10 }, mode: "FULL_TEST", status: "IN_PROGRESS" },
      ],
      [{ assessmentId: 20, status: "IN_PROGRESS" }],
    );
    assert.equal(done.size, 0);
  });

  it("marks a Speaking & Writing or 4-skill exam once its session completed", () => {
    const done = completedExamIds([lr, four], [], [{ assessmentId: 20, status: "COMPLETED" }]);
    assert.deepEqual([...done], [2]);
  });
});
