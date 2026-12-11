# Smart Quotes Normalization Implementation

## Overview
Added automatic normalization of "smart quotes" (also called "curly quotes" or "typographic quotes") in the rule parser to handle cases where users accidentally copy-paste rules from text editors or word processors that convert regular quotes to smart quotes.

## Changes Made

### 1. Parser Enhancement (`src/server/core/ruleParser/parseRules.ts`)

Added `normalizeSmartQuotes()` function that:
- Recursively traverses all parsed YAML content after parsing
- Normalizes all four smart quote variants to regular ASCII quotes:
  - `\u201C` (left double quote `"`) → `"`
  - `\u201D` (right double quote `"`) → `"`
  - `\u2018` (left single quote `'`) → `'`
  - `\u2019` (right single quote `'`) → `'`
- Handles smart quotes in:
  - Direct string values
  - Array items
  - Nested objects (author, subreddit, filters, etc.)
  - All string fields throughout the rule configuration

**Integration Point:** The normalization is applied immediately after YAML parsing and before schema validation, ensuring all downstream processing receives clean data.

### 2. Comprehensive Test Coverage

Added 25+ test cases (`src/server/core/ruleParser/parseRules.test.ts`) covering:

#### Basic Normalization
- Smart quotes in simple string values
- Smart quotes in nested conditions (author, subreddit)
- Smart quotes in action fields (comment, action_reason)
- Smart quotes in regex patterns

#### Preservation of Content
- Smart quotes *within* string content are preserved after normalization
  - e.g., `"Text with 'smart' quotes"` normalizes to `Text with 'smart' quotes`
  - All four variants preserved correctly within content
- Mixed content with multiple different quote types
- Arrays with mixed content (some items with quotes, some without)

#### Edge Cases
- All four smart quote variants simultaneously in one string
- Smart quotes in regex patterns with regex special characters
- Nested structures with smart quotes at multiple levels
- Arrays where individual items contain smart quotes

## Unicode Code Points

The implementation normalizes these Unicode characters:

| Character | Unicode | Name | Regular Equivalent |
|-----------|---------|------|-------------------|
| `"` | U+201C | LEFT DOUBLE QUOTATION MARK | `"` |
| `"` | U+201D | RIGHT DOUBLE QUOTATION MARK | `"` |
| `'` | U+2018 | LEFT SINGLE QUOTATION MARK | `'` |
| `'` | U+2019 | RIGHT SINGLE QUOTATION MARK | `'` |

## User Experience

### Before
```yaml
title: ["Strands","Fibres"]  # From copied text with smart quotes
# Error or unexpected behavior in search
```

### After
```yaml
title: ["Strands","Fibres"]  # Automatically normalized
# Works correctly regardless of quote type
```

## Testing Results
- All 206 tests pass
- Specifically tested normalization in:
  - Search conditions (title, body, flair_text, etc.)
  - Author conditions (display_name, bio_text, social_links)
  - Action fields (comment, action_reason)
  - Regex patterns
  - Array items
  - Nested structures

## Performance Impact
- Minimal: runs once per rule during initial parsing
- Only recursively processes each object/array once
- Uses native `String.replaceAll()` which is optimized in modern JavaScript

## Compatibility
- Fully backward compatible
- Rules without smart quotes are unaffected
- Rules with regular ASCII quotes continue to work unchanged
- Mixed smart and regular quotes work correctly
