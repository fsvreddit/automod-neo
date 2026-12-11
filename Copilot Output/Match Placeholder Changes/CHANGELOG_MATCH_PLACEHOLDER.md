# Match Placeholder Enhancement - Full Changelog

## v1.4.0 (This Release)

### New Feature: Full-Name Multi-Category Match Placeholders

Added support for the undocumented "full-name" match placeholder syntax from original AutoModerator, enabling flexible multi-field matching in action templates.

### What's New

#### Multi-Category Match Syntax

You can now specify multiple categories in a single match placeholder, with the first matching category being used. This is particularly useful for author-related checks where you want to match against multiple fields.

**Examples:**

```yaml
# Match bio_text or social_links, whichever has content matching the rule
author:
  bio_text (regex): 'suspicious_pattern'
  social_links (regex): 'spam_domain.com'
  
comment: "Match found in: {{match-bio_text+social_links}}"
```

```yaml
# Check multiple content fields
title (regex): 'WARNING|ALERT'
body (regex): 'promotional'
domain: 'blocked-site.com'

set_flair: ['Flagged', '{{match-title+body+domain}}']
```

```yaml
# Use specific capture groups from multiple fields
title (regex): 'Price:\s*\$(\d+)'
body (regex): 'Cost:\s*(\d+)'

comment: "Amount found: ${{match-title+body#1}}"
```

#### Supported Syntax Variations

| Syntax | Description |
|--------|-------------|
| `{{match}}` | First match of first category |
| `{{match-title}}` | First match of "title" category |
| `{{match-title-2}}` | 2nd match/capture group of "title" |
| `{{match-title+body}}` | First match from title or body |
| `{{match-title+body-2}}` | 2nd match from title or body |
| `{{match-title+body#2}}` | 2nd match from title or body (# or - work) |
| `{{match-bio_text+social_links}}` | Works with underscored category names |
| `{{match-title+body+domain#3}}` | Unlimited categories |

### How It Works

When you use a multi-category placeholder like `{{match-title+body}}`:

1. The system checks if the "title" category has any matching results
2. If it does, it returns the first match from that category
3. If not, it checks the "body" category
4. This continues for each category specified
5. If no categories have matches, an empty string is returned

### Backward Compatibility

✅ **100% backward compatible** - All existing match placeholder syntax continues to work exactly as before:

- `{{match}}` works the same
- `{{match-category}}` works the same  
- `{{match-category-N}}` works the same
- Both `-` and `#` can be used as index separators
- Fallback behavior for unspecified categories unchanged

**No changes required to existing rules** - they will continue to work as expected.

### Implementation Details

**Changes Made:**
- Modified `src/server/core/ruleActions/actionRules.ts` - `valueWithPlaceholdersReplaced()` method
- Updated regex pattern to support `+` character in category specifications
- Added logic to split and iterate through multiple categories

**Regex Pattern:**
```
/{{match(?:-([a-z0-9_+]+))?(?:[#-](\d+))?}}/g
```

Supports:
- Alphanumeric category names (e.g., `title`, `body`)
- Underscored names (e.g., `bio_text`, `social_links`)  
- Numeric characters (e.g., `social_links1`)
- Multiple categories separated by `+`
- Numeric index with `#` or `-` separator

### Test Coverage

7 new comprehensive test cases added to verify:
- Single category matching with index
- Multi-category basic matching
- Multi-category with index specification
- Empty result handling
- Category ordering and precedence
- Backward compatibility with old syntax
- Underscored category names (bio_text, social_links)
- Many categories combined

**All 190 tests pass** (183 existing + 7 new)

### Real-World Use Cases

#### Case 1: Author Credential Verification
```yaml
type: comment
author:
  bio_text (regex): 'scammer|fraud'
  social_links (regex): 'malicious-domain\.com'
  
modmail: "Potential issue found in {{match-bio_text+social_links}}"
```

#### Case 2: Multi-Field Content Filtering
```yaml
type: post
title (regex): 'free.*now|limited.*offer'
body (regex): 'act.*fast|urgency'
url: 'known-spam-domain.com'

set_flair: ['Flagged for Review', '{{match-title+body+domain}}']
```

#### Case 3: Regex Capture Groups
```yaml
type: post
title (regex): 'Price.*?:\s*\$(\d+)(?:\.(\d{2}))?'
body (regex): 'Cost.*?:\s*(\d+)'

comment: "Price information found: {{match-title+body#1}}"
```

### Breaking Changes

None - this is a purely additive feature with full backward compatibility.

### Notes for Rule Authors

- Use multi-category syntax when you want to match the same pattern across multiple fields
- Order matters: `{{match-title+body}}` will prefer title matches over body
- The placeholder is replaced with the first matching value found
- For single fields, the old syntax (e.g., `{{match-title}}`) remains simpler and clearer

### Documentation

New documentation files created:
- `MATCH_PLACEHOLDER_SYNTAX.md` - Complete syntax guide
- `IMPLEMENTATION_SUMMARY.md` - Technical implementation details

See these files for comprehensive examples and edge case handling information.

### Questions?

Refer to the included documentation or the existing test cases in `src/server/core/ruleActions/actionRules.test.ts` for more examples and edge case handling.
