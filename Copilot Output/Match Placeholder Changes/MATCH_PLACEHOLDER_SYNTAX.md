# Match Placeholder Syntax Documentation

This document describes the full match placeholder syntax supported by Automod Neo, including the undocumented "full name" syntax for combining multiple field matches.

## Basic Syntax

### `{{match}}`
Returns the first match from the first search condition category.

**Example:**
```yaml
title: ['cat', 'dog']
set_flair: ['', '{{match}}']
```
Result: Flair CSS class will be set to whichever word matched ('cat' or 'dog')

### `{{match-category}}`
Returns the first match from a specific search condition category.

**Example:**
```yaml
title: ['red', 'blue']
body: ['warm', 'cold']
set_flair: ['', '{{match-title}}']  # Will use title match, not body
```

### `{{match-category-N}}`
Returns the Nth match from a specific category, or the Nth capture group from a regex.

**Example:**
```yaml
title (regex): '(color[:\s]+)?(\w+)'
set_flair: ['', '{{match-title-2}}']  # Uses 2nd capture group
```

Note: `{{match-category-1}}` is equivalent to `{{match-category}}` and returns the entire match (or first capture group).

## Full-Name Multi-Category Syntax

The following syntax allows specifying multiple categories and combining them. This is useful when you want to match against multiple fields but only use the first one that has a match.

### `{{match-cat1+cat2}}`
Returns the first match from the first category in the list that has a match.

**Example:**
```yaml
author:
  bio_text (regex): 'suspicious_pattern'
  social_links (regex): 'spam_domain'
comment: "Match found in {{match-bio_text+social_links}}"
```

If the author's bio_text matches, it returns that match. If bio_text doesn't match but social_links does, it returns the social_links match.

### `{{match-cat1+cat2+cat3+...}}`
Supports any number of categories.

**Example:**
```yaml
title (regex): 'pattern1'
body (regex): 'pattern2'
url: 'domain'
comment: "Matched: {{match-title+body+domain}}"
```

### `{{match-cat1+cat2#N}}` or `{{match-cat1+cat2-N}}`
Returns the Nth match (or Nth capture group) from the first category in the list that has a match.

Both `#` and `-` are supported as separators for consistency with the original syntax.

**Example:**
```yaml
title (regex): '(word1)(word2)(word3)'
body (regex): '(other1)(other2)'
comment: "Match: {{match-title+body#2}}"
```

Result: Returns the 2nd capture group from title (or 2nd match from body if title doesn't match)

## Backward Compatibility

All existing match placeholder syntax is fully supported:

- `{{match}}` - First match of first category ✓
- `{{match-category}}` - Single category, first match ✓
- `{{match-category-2}}` - Single category, Nth match/capture group ✓

The implementation uses a unified regex pattern that supports both old and new syntax seamlessly.

## Implementation Details

**Regex Pattern:** `/{{match(?:-([a-z0-9_+]+))?(?:[#-](\d+))?}}/g`

This pattern matches:
- `{{match}}` - No category specified
- `{{match-category}}` - Single category (letters, digits, underscores)
- `{{match-cat1+cat2}}` - Multiple categories (with + separator)
- `{{match-category#1}}` or `{{match-category-1}}` - With numeric index
- Any combination of the above

**Category Resolution Order:**

For multi-category placeholders like `{{match-title+body}}`:
1. Check if "title" category has matches → use first match
2. If "title" has no matches, check if "body" category has matches → use first match
3. If neither has matches, replace with empty string

**Fallback Behavior:**

For single-category placeholders like `{{match-nonexistent}}`:
- If the specified category doesn't exist, falls back to the first category's first match
- This maintains compatibility with existing behavior where unspecified categories default to the first category

## Examples

### Example 1: Author Credentials Check
```yaml
type: comment
author:
  bio_text (regex): 'scammer'
  social_links (regex): 'spam_domain\.com'
comment: |
  Your {{match-bio_text+social_links}} was flagged for review.
```

### Example 2: Content Matching
```yaml
type: post
title (regex): '(WARNING|ALERT|URGENT)'
body (regex): '(spam|promotional)'
url: 'suspicious-site.com'
set_flair: ['Flagged', '{{match-title+body+domain}}']
```

### Example 3: Capture Groups
```yaml
type: post
title (regex): 'Price:\s*\$(\d+)(?:\.(\d{2}))?'
body (regex): 'Cost:\s*(\d+)'
comment: "Price found: {{match-title#1}}"  # Returns the dollar amount
```
