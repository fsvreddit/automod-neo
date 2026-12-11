# Changelog

This page shows a history of previous updates to Automod Neo.

### v1.2.0

* Remove regex performance validation due to the issues it causes moderators setting up rules
* Rules are now backed up after save to the wiki page `automod-neo-backup`, allowing restore

### v1.1.0

* Fixed issue with rules with `alert_webhook` parameters not sending Discord/Slack alerts
* Restore the ability to have rules that combine regex checks with other modifiers e.g. `body (regex, includes)` or `body+title: (regex, full-text)`
* Improve performance of rule validation especially when little has changed
* Fixed behaviour of `{{body}}`, `{{domain}}` and `{{url}}` placeholders for crossposts - these now substitute the values from the original submission in line with Automod's behaviour
* Add `log_to_webhook` directive to allow rules to be debugged via logs to a Discord server at an individual rule level

### v1.0.0

* Add `set_contest_mode` for posts (base item and parent submission)
* Reduce sensitivity of regex safety checker
* Add `alert_webhook` parameter to rules with `discord_alert` directives, to allow rule-specific webhook overrides (supports Slack as well)
* Fixed bug checking standard conditions on comments
* Add `{{author_uppercase}}` placeholder
* Add `uppercase_footer` directive on rules

### v0.8.0

* Add `is_locked` check for posts and comments at any level
* Add `paragraph_count` check for posts and comments at any level

### v0.7.0

* Fixed an issue that caused update notifications to be sent every day until the app is upgraded. Notifications will now be sent only once.
* Added regular expression safety checking. Now, when you save rules, regexes will be checked for safety and ones that could potentially cause issues to Devvit's infrastructure will be flagged up.
* Prevent rules from running on posts or comments deleted immediately after an edit (e.g. where they are being mass edited then deleted)
* Fixed issue with author flair_template_id checks not passing validation or working

### v0.6.2

* Fix broken validation of `social_link_title` on author checks

### v0.6.1

* Fix broken validation of `is_nsfw` for the base submission item

### v0.6.0

* `comment` and `comment_stickied` now works for parent submissions
* Add `is_approved` check on posts, comments and parent submissions
* Fix behaviour of `includes-word` search checks where the search term starts with punctuation
* Add `parent_comment` checks and actions
* Add `image_count` check on post checks
* Add `user_report_reason` and `mod_report_reason` check on posts and comments
* Improve reliability of comment submission to work around Reddit rate limiting issues
* Performance improvements

### v0.5.0

* Add `~day_of_week` directive to the base item
* Fall back to outgoing modmail if users have chats disabled when using `message` directive
* Internal modmail notifications no longer include the "I am a bot..." footer
* DMs to users and internal modmail notifications now include the permalink of the post/comment they relate to
* DMs to users and replies left to posts/comments now prepopulate the message body with the permalink of the post/comment they relate to in the "message the moderators of this subreddit" link
* Add `comment_count` check for posts
* Better message/modmail subject defaults
* `{{title}}` placeholder now works consistently with AutoModerator even for rules that react to comments
* Add `{{parent_submission_author}}` placeholder for rules that act on comments
* Add option to skip processing rules on posts or comments that AutoModerator has already acted on
* Prevent duplicate comments from being added if a rule runs more than once on a post or comment
* Add `is_banned` check on all `author` nodes

### v0.4.0

* Reinstate support for `flair_template_id` checks on the base item author
* Add support for non-alphanumeric characters +, - and _ after # differentiators on search checks
* Add `social_link_title` search check on authors
* Add `day_of_week` directive to the base item
* Fixed `body_shorter_than` and `body_longer_than` when checking posts
* Fixed Slack webhook support

### v0.3.0

* Correct behaviour of `set_locked`
* Prevent duplicate actions on posts
* Support alternate `author` name shorthand supported by OG AutoModerator e.g. `author: ['user1', 'user2']` and the corresponding `~author` check
* Fixed bug with `account_age` checks which prevented values without units from working correctly
* Fixed bug with `set_flair` actions that used dictionaries from not working
* Added `age` check on posts, comments and parent submissions
* Permit attributes to be in mixed-case
* Treat whitespace between keys and modifiers as optional (e.g. `title(regex)` now works)

### v0.2.2

* Fixed a bug checking comments where `type:` was not specified
* Add Slack webhook support via the `discord_alert` action
* Send notifications when Automod Neo is upgraded (enabled by default)
* Add `is_nsfw` attribute to post and author checks
