# Migrating to Automod Neo

This page outlines the best practices and suggestions for migrating an existing AutoModerator configuration to Automod Neo.

## Modifications needed to rules

The vast majority of rules need **no modification** to work with Automod Neo. There are a few exceptions, mainly due to different regular expression syntax, but also due to some features that Automod Neo cannot support,

### Regular expressions

Native AutoModerator uses Python regular expression syntax, and Automod Neo uses Javascript syntax (All Dev Platform apps are written in Typescript, which is related to JavaScript)

If your Python regexes uses any of the following features, you will need to translate your regexes:

* Named capture groups and named backreferences
* Inline flags (e.g. switching between case sensitive and case insensitive mid-regex)
* Scoped inline modifiers
* Unicode escapes
* Conditional subpatterns
* Recursion/subroutines
* Atomic groups

Most regexes will not use these features and can be used without modification.

If you do need to modify regexes, I recommend using [Regex101](https://regex101.com/)'s translation feature - translating *to* Javascript syntax is a free feature.

### Unsupported features

Automod Neo cannot currently support the following features:

* All CQS checks
* is_original_content on post checks
* Set Original Content
* Temporary Events label
* the `media_description` check and associated placeholder

On submissions:

* `discussion_type`
* `is_meta_discussion`

Some of these may become possible in the future depending on changes to the Dev Platform.

## Migration strategy

There are three main approaches for migrating from existing Automod to Automod Neo. The most important thing is to not have the same rule operating in both AutoModerator and Automod Neo on a "real" subreddit to avoid duplicate actions.

There is no single right approach, this is down to you and your preferences.

One thing that I suggest doing, regardless of approach, is to give all of your rules a `friendly_name` attribute as this makes pinpointing errors in your configuration much easier.

### Big Bang

This involves taking your entire AutoModerator config, putting it into Automod Neo and then blanking out AutoModerator's configuration once the Automod Neo config saves successfully.

This should, in most cases, be a fairly seamless move but you may want to use a more cautious approach.

### Rule by rule (hybrid migration)

This involves taking a rule (or small number of rules) at a time and moving them over. This is recommended if you want to be cautious - perhaps by moving lower priority rules first.

It is also a good approach for subreddits with full existing access to AutoModerator, but want to get ahead of the curve before AutoModerator gets deprecated.

### Rules that use new features only

This involves leaving most of your existing configuration intact in AutoModerator, but moving rules that you want to add new features to (e.g. Discord/Slack alerts, user bio checks) into Automod Neo.

This is recommended for subreddits who may not wish to make the leap completely yet but wish to take advantage of new features in Neo.

## Testing

One approach you can use is to deploy rules to a testing subreddit, and test the rules there. However if you are going to do this, be **very** wary, especially on young alt accounts, of testing anything like profanity or hate speech filters so that you do not risk getting your account actioned by Admin.
