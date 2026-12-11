# Implementation Summary: total_reports Numeric Comparator

## Objective
Implement `total_reports` as a numeric comparator to track the cumulative count of all user reports received on posts/comments over a 28-day rolling window, addressing the limitation that Reddit's `reports` property only reflects non-dismissed reports.

## Status
✅ **COMPLETE** - All 219 tests passing

## Changes Made

### 1. Core Tracking Module
**File:** `src/server/core/totalReportsTracking.ts` (NEW)
- `incrementTotalReports(targetId)` - Atomic increment with auto-expiry
- `getTotalReports(targetId)` - Query current total
- `resetTotalReports(targetId)` - Delete counter (testing)
- Redis operations: INCRBY (increment), GET (read), DEL (delete), EXPIRE (28-day TTL)

**File:** `src/server/core/totalReportsTracking.test.ts` (NEW)
- 8 unit tests for tracking behavior
- Mocked Redis operations
- Covers increment, retrieval, independence, TTL, and reset

### 2. Type System
**File:** `src/server/core/types.ts` (MODIFIED)
- Confirmed `total_reports?: string` type in `PostOrCommentCondition` interface
- Accepts numeric comparator format: `>= 5`, `< 3`, `= 10`, etc.

### 3. Schema Validation
**File:** `src/server/core/ruleParser/automodSchema.ts` (MODIFIED)
- Added to `postConditionSchema`: `total_reports: { type: "string", nullable: true, pattern: numericComparatorPattern }`
- Added to top-level `automodSchema`: Same pattern for rule-level checks
- Validates format: `^(<|>|<=|>=|=)?\s?(-?\d+)$`

**File:** `src/server/core/ruleParser/parseRules.test.ts` (MODIFIED)
- 5 new tests covering:
  - Parsing submission-level `total_reports`
  - Parsing comment-level `total_reports`
  - Parsing nested `parent_submission.total_reports`
  - Invalid format rejection
  - Schema validation

### 4. Report Triggers
**File:** `src/server/triggers/handlePostReport.ts` (MODIFIED)
- Added import: `import { incrementTotalReports } from "../core/totalReportsTracking"`
- Call `await incrementTotalReports(request.post.id as T3)` before rule evaluation

**File:** `src/server/triggers/handleCommentReport.ts` (MODIFIED)
- Added import: `import { incrementTotalReports } from "../core/totalReportsTracking"`
- Call `await incrementTotalReports(request.comment.id as T1)` before rule evaluation

### 5. Rule Evaluation
**File:** `src/server/core/ruleExecution/ruleChecker.ts` (MODIFIED)
- Added import: `import { getTotalReports } from "../totalReportsTracking"`
- In `checkPostAgainstCondition()`: 
  - New check after `rule.reports`: Query Redis, compare with threshold
  - Logs: `${post.id} does not match total_reports condition...`
- In `checkCommentAgainstCondition()`:
  - New check after `condition.reports`: Same pattern for comments
  - Uses existing `meetsNumericThreshold()` utility

### 6. Module Exports
**File:** `src/server/core/index.ts` (MODIFIED)
- Added: `export * from "./totalReportsTracking.js"`

## Architecture

```
Report Event
    ↓
handlePostReport / handleCommentReport (triggers)
    ↓
incrementTotalReports() 
    ↓ (if count == 1)
redis.expire() [28 days]
    ↓
ruleChecker.checkPost/checkComment()
    ↓
getTotalReports() → meetsNumericThreshold()
    ↓
Rule action execution
```

## Test Coverage

| Component | Tests | Status |
|-----------|-------|--------|
| Tracking (increment/get/reset) | 8 | ✅ PASS |
| Parsing (schema/format) | 5 | ✅ PASS |
| Existing functionality | 206 | ✅ PASS |
| **Total** | **219** | **✅ ALL PASS** |

## Key Features

### ✓ Time-Window Persistence
- 28-day rolling window via Redis TTL
- Automatically expires without cleanup code
- Counts all reports received in window

### ✓ Atomic Operations
- Redis INCRBY for thread-safe counting
- No race conditions or data loss
- Consistent across multiple report events

### ✓ Independent Tracking
- Separate counter per post/comment
- Scales horizontally (each has own key)
- No interference between items

### ✓ Flexible Comparisons
- Operators: `>=`, `>`, `<=`, `<`, `=`
- Examples: `total_reports: ">= 10"`
- Composable with other conditions

### ✓ Transparent TTL Management
- TTL set only on first report (count=1)
- Not reset on subsequent increments
- Preserves original report time window

## Usage Examples

### Simple Flag
```yaml
---
friendly_name: "Flag heavily reported content"
total_reports: ">= 20"
action: report
report_reason: "High report volume"
```

### Combined Checks
```yaml
---
friendly_name: "New spam detector"
age: "< 1 hour"
reports: ">= 2"
total_reports: ">= 5"
action: remove
comment: "Early spam signal detected"
```

### Parent Submission Check
```yaml
---
friendly_name: "Flag comments on controversial posts"
type: comment
parent_submission:
  total_reports: ">= 15"
action: comment
comment: "This is in a highly reported thread"
```

## Performance

| Operation | Complexity | Redis Calls |
|-----------|-----------|-------------|
| Report increment | O(1) | 1-2 (1 incrBy, 1 expire if first) |
| Rule evaluation | O(1) | 1 (get) |
| Memory per item | ~100 bytes | Auto-expires |
| Concurrent reports | Thread-safe | INCRBY is atomic |

## Files Changed

```
Modified: 7 files
  - src/server/core/index.ts
  - src/server/core/types.ts  
  - src/server/core/ruleExecution/ruleChecker.ts
  - src/server/core/ruleParser/automodSchema.ts
  - src/server/core/ruleParser/parseRules.test.ts
  - src/server/triggers/handlePostReport.ts
  - src/server/triggers/handleCommentReport.ts

New: 4 files
  + src/server/core/totalReportsTracking.ts
  + src/server/core/totalReportsTracking.test.ts
  + TOTAL_REPORTS_IMPLEMENTATION.md (detailed docs)
  + TOTAL_REPORTS_QUICK_REFERENCE.md (user guide)
```

## Backward Compatibility

✅ **Fully backward compatible**
- `total_reports` is optional (like all other comparators)
- Existing `reports` checks unchanged
- No breaking changes to APIs
- No migration needed

## Verification Checklist

- ✅ Type definition in place
- ✅ Schema validation working
- ✅ Parsing tests passing
- ✅ Trigger integration complete
- ✅ Rule checker implementation done
- ✅ All 219 tests passing
- ✅ Build successful
- ✅ Documentation complete
- ✅ No breaking changes
- ✅ Performance O(1) for all operations

## Future Enhancements

1. **Historical Analytics** - Query/aggregate reports over time
2. **Report Trending** - Detect velocity changes
3. **Webhook Notifications** - Alert on report milestones
4. **Dashboard Widget** - Visualize heavily reported content
5. **Report Type Tracking** - Distinguish spam/abuse/harassment

## Deployment Notes

### Pre-Deployment
- No database migrations required (Redis keys auto-expire)
- No configuration changes needed
- Fully backward compatible

### Post-Deployment
- Monitor Redis memory usage (28-day TTL prevents bloat)
- Initial rules will have `total_reports` data only from deployment onward
- Historical data not available for older content

### Monitoring
- Track Redis `totalReports:*` key count
- Monitor increment frequency per subreddit
- Verify TTL cleanup (should maintain stable key count)
