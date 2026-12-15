import { DomainError } from "./errors.js";
import type { DeviceResult } from "./types.js";
import type { TestDetail } from "./test-detail.js";

export function calculateDeviceResult(
  details: readonly Pick<TestDetail, "result">[],
): DeviceResult {
  if (details.length === 0) {
    throw new DomainError(
      "EMPTY_TEST_DETAILS",
      "At least one test detail is required.",
    );
  }

  return details.every((detail) => detail.result === "qualified")
    ? "qualified"
    : "unqualified";
}
