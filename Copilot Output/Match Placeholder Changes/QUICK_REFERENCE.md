# Match Placeholder Quick Reference

## 🎯 Quick Answer: What's New?

You can now use `{{match-category1+category2}}` to match multiple fields!

```yaml
# BEFORE (didn't work)
{{match-bio_text+social_links}}    # ❌ Resulted in empty []

# AFTER (now works!)
{{match-bio_text+social_links}}    # ✅ Uses first matching value
```

---

## 📋 Complete Syntax Chart

| Syntax | Category Behavior | Index Behavior | Example |
|--------|---|---|---|
| `{{match}}` | First category | First item | "Title matched: cat" |
| `{{match-title}}` | Specific | First item | "Title: cat" |
| `{{match-title-2}}` | Specific | 2nd item | "2nd match: dog" |
| `{{match-title+body}}` | Try title, then body | First item | "Content: cat" |
| `{{match-title+body-2}}` | Try title, then body | 2nd item | "2nd: dog" |
| `{{match-title+body#2}}` | Try title, then body | 2nd item | Same (# or - works) |

---

## 🔥 Most Common Use Cases

### Use Case 1: Author Properties
```yaml
author:
  bio_text (regex): 'pattern1'
  social_links (regex): 'pattern2'

comment: "Match: {{match-bio_text+social_links}}"
```
✅ Checks bio, then social_links

### Use Case 2: Content Fields
```yaml
title (regex): 'WARNING'
body (regex): 'promotional'

set_flair: ['Flagged', '{{match-title+body}}']
```
✅ Uses title match if present, else body

### Use Case 3: Multiple Categories
```yaml
title: 'word1'
body: 'word2'
domain: 'domain.com'

comment: "Found: {{match-title+body+domain}}"
```
✅ Checks title, body, then domain in order

---

## ✅ What Still Works (Backward Compatible)

All old syntax works **exactly the same**:

```yaml
# Old way (still works)
{{match}}                # First match
{{match-title}}          # Title match
{{match-title-2}}        # 2nd from title

# New way (also works)
{{match-title+body}}     # Title or body
{{match-title+body-2}}   # 2nd from either
```

🎉 **No need to change existing rules!**

---

## 🎓 Examples by Category Type

### Numbers in Category Names
```yaml
social_links1 (regex): 'pattern'

comment: "Match: {{match-social_links1}}"  # ✅ Works
```

### Underscores in Category Names  
```yaml
bio_text (regex): 'pattern'
social_links (regex): 'pattern'

comment: "Match: {{match-bio_text+social_links}}"  # ✅ Works
```

### Many Categories
```yaml
title+body+domain: 'pattern'

comment: "Match: {{match-title+body+domain}}"  # ✅ Works
```

---

## ⚡ Pro Tips

**Tip 1: Order Matters**
```yaml
# This will prefer title if both have matches
{{match-title+body}}

# This will prefer body if both have matches  
{{match-body+title}}
```

**Tip 2: Use Dash or Hash (Both Work)**
```yaml
{{match-title+body-2}}   # Uses dash
{{match-title+body#2}}   # Uses hash

# Both do the same thing - choose what you prefer
```

**Tip 3: Empty String if No Match**
```yaml
# If neither category matches, results in empty string
{{match-nonexistent1+nonexistent2}}  # → ""
```

---

## 📚 More Information

- **Full Guide:** See `MATCH_PLACEHOLDER_SYNTAX.md`
- **Examples:** See `BEFORE_AFTER_DEMO.md`
- **Technical:** See `IMPLEMENTATION_SUMMARY.md`

---

## 🆘 Troubleshooting

**Q: I used `{{match-bio_text+social_links}}` but got an error**  
A: Make sure your rule defines those exact categories. Category names are case-sensitive.

**Q: My old rule with `{{match-title}}` stopped working**  
A: It shouldn't have. This is 100% backward compatible. Check if the category name is spelled correctly.

**Q: How do I use regex capture groups with multi-category?**  
A: Use the index: `{{match-title+body#2}}` for 2nd capture group from either field.

---

**Version:** 1.4.0  
**Status:** ✅ All 190 tests passing
