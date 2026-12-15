/**
 * A program's result that succeeded
 * @param {string} [stdout]
 */
export function ok(stdout = "") {
  return { code: 0, stdout, stderr: "" };
}

/**
 * A program's result that failed
 * @param {string} [stderr]
 * @param {number} [code]
 * @param {string} [stdout]
 */
export function failed(stderr = "", code = 1, stdout = "") {
  return { code, stdout, stderr };
}

/**
 * A program's result that printed this value as JSON, as gh and glab do
 * @param {unknown} value
 */
export function json(value) {
  return ok(JSON.stringify(value));
}

/**
 * An answer for the `exec` stand-in, by command line. Each key is the start of a command line, and the first key the
 * command line starts with gives its result. A result may be an Error, which the program throws as one Herdr cannot
 * start, or a function of the arguments. A command line no key starts fails
 * @param {Record<string, any>} answers
 */
export function shell(answers) {
  return async (/** @type {string} */ command, /** @type {string[]} */ args) => {
    const line = [command, ...args].join(" ");
    const start = Object.keys(answers).find((key) => line.startsWith(key));
    if (start === undefined) return failed(`not scripted: ${line}`);
    const answer = answers[start];
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(args) : answer;
  };
}

/**
 * The questions the mod asks gh and glab, each by the start of its command line, for `shell`'s answers
 */
export const Question = Object.freeze({
  OWNERS: "gh api graphql -f query={ viewer { login organizations",
  MERGES: "gh api graphql -f query={ viewer { login } e0",
  COMMITS: "gh api graphql -f query={ c0",
  RUNS: "gh api repos/",
  GROUPS: "glab api graphql -f query={ currentUser { groups",
  GITLAB_MERGES: "glab api graphql -f query={ currentUser { username",
  PIPELINES: "glab api graphql -f query={ d0",
  JOBS: "glab api graphql -f query={ project(",
  PLAY: "glab api graphql -f query=mutation { jobPlay",
  MERGE_REQUEST: "glab api projects/",
});

/**
 * How many times the mod asked a question
 * @param {{ executed: [string, string[], any][] }} recorded the stand-ins' record
 * @param {string} question one of Question
 */
export function asked(recorded, question) {
  return recorded.executed.filter(([command, args]) => [command, ...args].join(" ").startsWith(question)).length;
}
