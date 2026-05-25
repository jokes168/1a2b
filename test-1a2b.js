const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");

function extractFunction(name) {
  const start = html.indexOf(`function ${name}`);
  assert.notEqual(start, -1, `${name} should exist`);

  let depth = 0;
  let end = start;
  let enteredBody = false;

  for (; end < html.length; end += 1) {
    const char = html[end];
    if (char === "{") {
      depth += 1;
      enteredBody = true;
    }
    if (char === "}") {
      depth -= 1;
      if (enteredBody && depth === 0) {
        end += 1;
        break;
      }
    }
  }

  return html.slice(start, end);
}

function loadPureLogic(overrides = {}) {
  const context = {
    secret: [],
    guesses: [],
    ...overrides,
  };

  const source = `
    ${extractFunction("makeSecret")}
    ${extractFunction("validateGuess")}
    ${extractFunction("scoreGuess")}
    return {
      makeSecret,
      validateGuess: (guess) => {
        const guesses = context.guesses;
        ${extractFunction("validateGuess").replace(/^function validateGuess\(guess\) \{/, "").replace(/\}$/, "")}
      },
      scoreGuess: (guess) => {
        const secret = context.secret;
        ${extractFunction("scoreGuess").replace(/^function scoreGuess\(guess\) \{/, "").replace(/\}$/, "")}
      }
    };
  `;

  return Function("context", source)(context);
}

test("makeSecret generates four unique numeric digits", () => {
  const { makeSecret } = loadPureLogic();

  for (let index = 0; index < 100; index += 1) {
    const secret = makeSecret();
    assert.equal(secret.length, 4);
    assert.equal(new Set(secret).size, 4);
    assert.match(secret.join(""), /^\d{4}$/);
  }
});

test("validateGuess rejects incomplete input", () => {
  const { validateGuess } = loadPureLogic();

  assert.equal(validateGuess("123"), "請輸入完整的四位數字。");
  assert.equal(validateGuess("12a4"), "請輸入完整的四位數字。");
});

test("validateGuess rejects repeated digits", () => {
  const { validateGuess } = loadPureLogic();

  assert.equal(validateGuess("1123"), "四個數字不能重複。");
});

test("validateGuess rejects duplicate guesses", () => {
  const { validateGuess } = loadPureLogic({
    guesses: [{ guess: "1234", a: 0, b: 0 }],
  });

  assert.equal(validateGuess("1234"), "這組數字已經猜過了。");
});

test("validateGuess accepts a new four-digit unique guess", () => {
  const { validateGuess } = loadPureLogic();

  assert.equal(validateGuess("1234"), "");
});

test("scoreGuess matches the documented sample", () => {
  const { scoreGuess } = loadPureLogic({ secret: "1234".split("") });

  assert.deepEqual(scoreGuess("1357"), { a: 1, b: 1 });
});

test("scoreGuess returns 4A0B for the correct answer", () => {
  const { scoreGuess } = loadPureLogic({ secret: "9071".split("") });

  assert.deepEqual(scoreGuess("9071"), { a: 4, b: 0 });
});

test("scoreGuess handles all correct digits in wrong positions", () => {
  const { scoreGuess } = loadPureLogic({ secret: "1234".split("") });

  assert.deepEqual(scoreGuess("4321"), { a: 0, b: 4 });
});

test("reveal answer button exists in the answer area", () => {
  assert.match(html, /<button class="secondary" id="revealAnswer" type="button">公布答案<\/button>/);
});

test("reveal answer button renders the secret and keeps the game playable", () => {
  assert.match(html, /revealAnswerButton\.addEventListener\("click", \(\) => \{/);
  assert.match(html, /renderSecret\(true\);/);
  assert.match(html, /setMessage\("答案已公布，本局仍可繼續猜。"\);/);
});

test("fireworks container and animation are present", () => {
  assert.match(html, /<div class="fireworks" id="fireworks" aria-hidden="true"><\/div>/);
  assert.match(html, /@keyframes burst/);
  assert.match(html, /function launchFireworks\(\) \{/);
});

test("correct answer launches fireworks", () => {
  assert.match(html, /if \(score\.a === 4\) \{/);
  assert.match(html, /launchFireworks\(\);/);
});
