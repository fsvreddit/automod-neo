# Total Reports - Quick Reference

## What is `total_reports`?

A **numeric comparator** that tracks the **cumulative count of all reports** received on a post or comment over a **28-day rolling window**.

### Key Difference from `reports`

| Property | Scope | Value |
|----------|-------|-------|
| `reports` | Current active reports | Only non-dismissed reports |
| `total_reports` | Historical total | All reports received (including dismissed) |

## Usage

### Basic Syntax

```yaml
total_reports: "OPERATOR NUMBER"
```

### Operators

- `>=` - Greater than or equal to
- `>` - Greater than
- `<=` - Less than or equal to
- `<` - Less than
- `=` - Exactly equal to

### Examples

```yaml
# Flag heavily reported posts
total_reports: ">= 10"

# Remove new content if reports come in early
type: submission
age: "< 1 hour"
total_reports: ">= 3"
action: remove

# Combined checks
reports: ">= 2"           # Active reports must exist
total_reports: ">= 5"     # AND total has been high
action: report

# Whitelist or manual review override
reports: "< 1"            # Reports removed/dismissed
total_reports: ">= 20"    # But many were originally reported
action: comment
comment: "This content was reported frequently but cleared by mods."
```

## Common Patterns

### Pattern 1: Spam Detection
```yaml
---
friendly_name: "Potential spam"
type: submission
total_reports: ">= 15"
age: "< 24 hours"
action: filter
comment: "This submission has received many reports."
```

### Pattern 2: Quality Threshold
```yaml
---
friendly_name: "Highly controversial content"
title (regex): "controversial keywords"
total_reports: ">= 20"
action: report
report_reason: "Highly reported controversial content"
```

### Pattern 3: Trend Detection
```yaml
---
friendly_name: "Early spam signal"
type: comment
age: "< 30 minutes"
total_reports: ">= 2"
reports: ">= 1"
action: remove
comment: "Early spam detection (reports)"
```

### Pattern 4: Override Assistant
```yaml
---
friendly_name: "Manually cleared content"
body (includes): "legitimate phrase"
reports: "< 1"               # No active reports
total_reports: ">= 5"        # But was originally reported
action: comment
comment: "Note: This was reported but manually reviewed."
```

## Technical Details

### Storage
- Uses Redis for persistence
- Key format: `totalReports:{postId|commentId}`
- Automatically expires after 28 days

### Triggering
- Incremented on **every report event**
- Happens **before** rule evaluation
- Deduplicates at Reddit API level (5-minute window)

### Limitations
- No data for content reported before feature launch
- Cannot distinguish between report types (spam, abuse, etc.)
- Counts all reports equally regardless of reason

## Troubleshooting

### "total_reports condition not matching"

**Check:**
1. Is content older than 28 days? → Counter expires
2. Run `/mod/logs` to verify reports were received
3. Check rule syntax: `total_reports: ">= 5"` (space after operator optional)

### "My rule never triggers"

**Verify:**
```yaml
# ✓ Correct format
total_reports: ">= 10"

# ✗ Invalid format
total_reports: "10+"
total_reports: "more than 10"
total_reports: "10"  # Missing operator
```

### "Reports were dismissed but rule still matches"

**Expected behavior:** `total_reports` includes dismissed reports. Use `reports` check if you want active-only:

```yaml
# Remove only if active reports exist
reports: ">= 1"

# Flag if many came in (even if dismissed)
total_reports: ">= 10"
```

## Combining Checks

### And Logic (all must match)
```yaml
age: "< 1 hour"
reports: ">= 2"
total_reports: ">= 5"
# → Content is new AND has active reports AND was heavily reported
```

### Or Logic (use separate rules)
```yaml
---
friendly_name: "Either recent reports OR historical pattern"
type: submission
total_reports: ">= 20"
action: report

---
friendly_name: "Or high current reports on old post"
type: submission
reports: ">= 10"
action: report
```

## Related Features

- **`reports`** - Current active report count
- **`age`** - Time since creation (combine for time-window checks)
- **`comment_count`** - Activity level indicator
- **Standard conditions** - Pre-built spam/abuse patterns

## Support

For issues or questions:
1. Check rule syntax in logs
2. Verify Redis connectivity
3. Ensure report triggers are running
4. Test with simple rule first: `total_reports: ">= 1"`
