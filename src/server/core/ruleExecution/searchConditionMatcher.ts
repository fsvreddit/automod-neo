import escapeStringRegexp from "escape-string-regexp";
import { Matches, SearchableText, SearchOption } from "../types";

export function searchTextMatches (input: string, textToMatch: string, options: SearchOption): string[] | undefined {
    if (options.negate) {
        const negatedOptions = { ...options, negate: false };
        const result = searchTextMatches(input, textToMatch, negatedOptions);
        if (result) {
            return;
        } else {
            return [];
        }
    }

    if (options.regex) {
        const flags = options.case_sensitive ? "u" : "iu";

        if (options.search_method === "includes-word") {
            const regexObj = new RegExp("(?:^|[^A-Za-z0-9_])(?:" + textToMatch + ")(?:$|[^A-Za-z0-9_])", flags);
            return regexObj.test(input) ? [textToMatch] : undefined;
        }

        if (options.search_method === "starts-with") {
            const regexObj = new RegExp("^(?:" + textToMatch + ")", flags);
            const match = input.match(regexObj);
            return match ? [match[0].trim()] : undefined;
        }

        if (options.search_method === "ends-with") {
            const regexObj = new RegExp("(?:" + textToMatch + ")$", flags);
            const match = input.match(regexObj);
            return match ? [match[0].trim()] : undefined;
        }

        if (options.search_method === "full-exact") {
            const regexObj = new RegExp("^(?:" + textToMatch + ")$", flags);
            const match = input.match(regexObj);
            return match ? [match[0].trim()] : undefined;
        }

        if (options.search_method === "full-text") {
            const strippedInput = input.trim().replace(/^[\p{P}\p{Z}]+|[\p{P}\p{Z}]+$/gu, "");
            const regexObj = new RegExp("^(?:" + textToMatch + ")$", flags);
            const match = strippedInput.match(regexObj);
            return match ? [match[0].trim()] : undefined;
        }

        // includes and domain: match anywhere in the input
        const regexObj = new RegExp(textToMatch, flags);
        const matches = input.match(regexObj);
        if (!matches) {
            return undefined;
        }

        const results: string[] = [];
        for (const match of matches) {
            if (typeof match === "string") {
                results.push(match.trim());
            } else {
                results.push("");
            }
        }

        return results;
    }

    if (options.search_method === "full-exact") {
        if (options.case_sensitive) {
            if (input === textToMatch) {
                return [textToMatch];
            } else {
                return;
            }
        } else {
            if (input.toLowerCase() === textToMatch.toLowerCase()) {
                return [textToMatch];
            } else {
                return;
            }
        }
    }

    if (options.search_method === "full-text") {
        // This matches text with leading or trailing punctuation and whitespace disregarded.
        const inputToCheck = textToMatch.trim().replace(/^[\p{P}\p{Z}]+|[\p{P}\p{Z}]+$/gu, "");
        if (options.case_sensitive) {
            if (input === inputToCheck) {
                return [textToMatch];
            } else {
                return;
            }
        } else {
            if (input.toLowerCase() === inputToCheck.toLowerCase()) {
                return [textToMatch];
            } else {
                return;
            }
        }
    }

    if (options.search_method === "starts-with") {
        if (options.case_sensitive) {
            if (input.startsWith(textToMatch)) {
                return [textToMatch];
            } else {
                return;
            }
        } else {
            if (input.toLowerCase().startsWith(textToMatch.toLowerCase())) {
                return [textToMatch];
            } else {
                return;
            }
        }
    }

    if (options.search_method === "ends-with") {
        if (options.case_sensitive) {
            if (input.endsWith(textToMatch)) {
                return [textToMatch];
            } else {
                return;
            }
        } else {
            if (input.toLowerCase().endsWith(textToMatch.toLowerCase())) {
                return [textToMatch];
            } else {
                return;
            }
        }
    }

    if (options.search_method === "includes-word") {
        const regex = new RegExp("(?:^|[^A-Za-z0-9_])" + escapeStringRegexp(textToMatch) + "(?:$|[^A-Za-z0-9_])", options.case_sensitive ? "" : "i");
        if (regex.test(input)) {
            return [textToMatch];
        } else {
            return;
        }
    }

    if (options.search_method === "includes") {
        if (options.case_sensitive) {
            if (input.includes(textToMatch)) {
                return [textToMatch];
            } else {
                return;
            }
        } else {
            if (input.toLowerCase().includes(textToMatch.toLowerCase())) {
                return [textToMatch];
            } else {
                return;
            }
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (options.search_method === "domain") {
        // Checks to see if the input is either the exact value, or a subdomain of the value. Ignores case-sensitive.
        const inputLower = input.toLowerCase();
        const textToMatchLower = textToMatch.toLowerCase();
        if (inputLower === textToMatchLower || inputLower.endsWith("." + textToMatchLower)) {
            return [textToMatch];
        } else {
            return;
        }
    }

    throw new Error(`Unknown search method: ${options.search_method}`);
}

export function searchConditionMatchesInput (input: string, condition: SearchableText): string[] | undefined {
    if (condition.options.negate) {
        const positiveOptions = { ...condition.options, negate: false };
        for (const text of condition.text) {
            if (searchTextMatches(input, text, positiveOptions)) {
                return;
            }
        }

        return [];
    }

    for (const text of condition.text) {
        const result = searchTextMatches(input, text, condition.options);
        if (result) {
            return result;
        }
    }

    return;
}

export function anySearchConditionMatchesInput (input: string, conditions: SearchableText[]): boolean {
    for (const condition of conditions) {
        const result = searchConditionMatchesInput(input, condition);
        if (!result) {
            return false;
        }
    }
    return true;
}

export function searchConditionsMatchInput (input: Record<string, string | string[]>, conditions: SearchableText[]): Matches[] | undefined {
    const matchesFound: Matches[] = [];

    for (const condition of conditions) {
        let fieldValueFound = false;
        let anyMatch = false;
        let firstTaggedMatches: string[] | undefined;

        for (const fieldName of condition.searchField) {
            const fieldValues = input[fieldName];
            let values: string[] = [];
            if (Array.isArray(fieldValues)) {
                values = fieldValues;
            } else if (typeof fieldValues === "string") {
                values = [fieldValues];
            }

            for (const fieldValue of values) {
                fieldValueFound = true;
                const result = searchConditionMatchesInput(fieldValue, condition);

                if (condition.options.negate) {
                    if (!result) {
                        return;
                    }
                    continue;
                }

                if (result) {
                    matchesFound.push({ category: fieldName, matches: result });
                    anyMatch = true;
                    if (condition.tag && !firstTaggedMatches) {
                        firstTaggedMatches = result;
                    }
                }
            }
        }

        if (condition.tag && firstTaggedMatches) {
            const taggedCategory = condition.searchField.join("+") + "#" + condition.tag;
            matchesFound.push({ category: taggedCategory, matches: firstTaggedMatches });
        }

        if (!fieldValueFound || (!condition.options.negate && !anyMatch)) {
            return;
        }
    }

    return matchesFound;
}
