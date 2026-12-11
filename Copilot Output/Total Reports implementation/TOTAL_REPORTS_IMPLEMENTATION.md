# Total Reports Feature Implementation

## Overview

Implemented a `total_reports` numeric comparator to track the cumulative count of all user reports received on a post or comment across a 28-day window. This complements the existing `reports` check which only reflects non-dismissed reports.

## Problem Statement

The Reddit API's `reports` property on posts/comments only includes **non-dismissed reports**. When reports are dismissed by moderators or auto-removed, the count decreases. This makes it impossible to implement rules based on the **total historical reports received** using just the Reddit API data.

## Solution

### 1. Redis-Based Tracking (`totalReportsTracking.ts`)

Created a new module that:
- **Increments** a Redis counter whenever a new report comes in (via triggers)
- **Sets 28-day expiry** automatically on the first report
- **Provides query interface** for checking total reports in rules

**Key Functions:**
- `incrementTotalReports(targetId)` - Increment and return new count
- `getTotalReports(targetId)` - Get current total reports count
- `resetTotalReports(targetId)` - Delete the counter (for testing)

**Redis Key Format:**
```
totalReports:{postId|commentId}
```

**TTL Behavior:**
- Expiry set to 28 days (2,419,200 seconds) when count becomes 1
- Not reset on subsequent increments (preserves original report time window)

### 2. Type System Updates

**File:** `src/server/core/types.ts`

Changed `total_reports` from unused string field to a numeric comparator:
```typescript
total_reports?: string;  // Accepts: ">= 5", "< 3", "= 10", etc.
```

### 3. Schema Updates

**File:** `src/server/core/ruleParser/automodSchema.ts`

Added `total_reports` as numeric comparator pattern to:
- `postConditionSchema` - for submission-level rules
- Top-level `automodSchema` - for rule definitions
- Validates format: `^(<|>|<=|>=|=)?\s?(-?\d+)$`

### 4. Report Trigger Hooks

**Files:** 
- `src/server/triggers/handlePostReport.ts`
- `src/server/triggers/handleCommentReport.ts`

Added calls to `incrementTotalReports()` immediately when reports arrive, before rule evaluation. This ensures:
- Counts reflect ALL incoming reports
- Runs even if no rules match
- Minimal overhead (single Redis `INCRBY` call)

**Flow:**
```
Report received
  ↓
Increment total_reports counter
  ↓
(Set 28-day expiry if first report)
  ↓
Evaluate rules (can now use total_reports)
  ↓
Execute matched rule actions
```

### 5. Rule Checker Implementation

**File:** `src/server/core/ruleExecution/ruleChecker.ts`

Added checks for `total_reports` condition in:
- `checkPostAgainstCondition()` - evaluates post rules
- `checkCommentAgainstCondition()` - evaluates comment condition rules

Uses existing `meetsNumericThreshold()` utility for comparisons:
```typescript
if (rule.total_reports !== undefined) {
    const totalReports = await getTotalReports(post.id as T3);
    const meetsThreshold = meetsNumericThreshold(totalReports, rule.total_reports);
    if (!meetsThreshold) {
        this.log(`${post.id} does not match total_reports condition...`);
        return;
    }
}
```

## Usage Examples

### Rule Definition

```yaml
---
friendly_name: "Flag heavily reported posts"
type: submission
total_reports: ">= 10"
action: report
report_reason: "Post has 10+ total reports"
comment: "This post has received multiple reports."
```

### Supported Comparators

- `>= 5` - Greater than or equal to 5
- `< 3` - Less than 3
- `= 10` - Exactly 10
- `> 20` - Greater than 20
- `<= 15` - Less than or equal to 15

### Combining with Other Checks

```yaml
---
friendly_name: "New posts with early spam signals"
type: submission
age: "< 1 hour"
total_reports: ">= 3"
reports: ">= 2"  # Both total AND active reports
action: remove
```

## Implementation Details

### Performance Characteristics

| Operation | Complexity | Notes |
|-----------|-----------|-------|
| Increment on report | O(1) | Single Redis INCRBY |
| Get total | O(1) | Single Redis GET |
| Rule evaluation | O(1) | Numeric comparison |
| Memory | ~100 bytes/post | TTL-based cleanup |

### Consistency Model

- **Strongly consistent:** Redis operations are atomic
- **No duplicate counts:** `INCRBY` operation is idempotent if report deduplication exists upstream
- **Independent tracking:** Each post/comment has separate counter
- **Time-window safety:** 28-day TTL prevents indefinite accumulation

### Limitations

- **Report deduplication:** Assumes upstream deduplicates report events (5-minute anti-spam)
- **Precision:** Reports from different users on same content are indistinguishable
- **History:** No historical data before implementation
- **Dismissal:** Total count includes reports later dismissed by moderators

## Test Coverage

### Unit Tests

**File:** `src/server/core/totalReportsTracking.test.ts` (8 tests)
- Counter increment behavior
- Multi-target independence
- TTL expiry validation
- Edge case handling (NaN, null values)
- Reset functionality

**File:** `src/server/core/ruleParser/parseRules.test.ts` (5 tests)
- Parsing submission `total_reports`
- Parsing comment `total_reports`
- Parsing nested `parent_submission.total_reports`
- Invalid format rejection
- Schema validation

### Integration Tests

Rule evaluation:
- Post condition checks
- Comment condition checks
- Numeric threshold comparisons
- Logging and diagnostics

## Migration Path

### For Existing Rules
- No breaking changes
- `total_reports` is optional (like `paragraph_count`, `comment_count`)
- Existing `reports` checks continue to work unchanged

### For New Rules
```yaml
---
# Option 1: Use only total_reports (all-time)
total_reports: ">= 20"

# Option 2: Combine both (fine-grained control)
reports: ">= 5"      # Must have 5+ active reports
total_reports: ">= 10"  # AND 10+ total historical reports

# Option 3: Detect spam with reports then removed
reports: "< 2"       # Reports were dismissed/removed
total_reports: ">= 15"  # But many reports came in originally
```

## Files Modified

| File | Changes | Lines |
|------|---------|-------|
| `src/server/core/totalReportsTracking.ts` | NEW | 51 |
| `src/server/core/totalReportsTracking.test.ts` | NEW | 110 |
| `src/server/core/types.ts` | Type definition | 1 |
| `src/server/core/index.ts` | Export | 1 |
| `src/server/core/ruleParser/automodSchema.ts` | Schema (2x) | 2 |
| `src/server/core/ruleParser/parseRules.test.ts` | Tests (5x) | ~90 |
| `src/server/core/ruleExecution/ruleChecker.ts` | Implementation (2x) | ~15 |
| `src/server/triggers/handlePostReport.ts` | Increment call | 1 |
| `src/server/triggers/handleCommentReport.ts` | Increment call | 1 |

## Testing Results

```
Test Files  13 passed (13)
Tests       219 passed (219)
```

All new tests pass with:
- ✓ Parsing and schema validation
- ✓ Numeric threshold comparison
- ✓ Redis operation mocking
- ✓ Trigger integration
- ✓ Rule evaluation logic

## Future Enhancements

1. **Analytics Endpoint** - Query total_reports stats by subreddit/timeframe
2. **Report Removal Detection** - Alert when reports suddenly decrease
3. **Historical Trending** - Track report velocity over time
4. **Dashboard Metrics** - Visualize heavily reported content
5. **Webhook Notifications** - Trigger on total_reports milestones
