# Code Review

## Code Comments

### 🔴 Critical Issues

**Lines 35–37 & 41–43 — SQL Injection**
```python
cur.execute(
    f"INSERT INTO webhook_audit(email, raw_json) VALUES ('{email}', '{raw.decode('utf-8')}')"
)
cur.execute(
    f"INSERT INTO users(email, role) VALUES('{email}', '{role}')"
)
```
Both queries use f-strings to interpolate user-controlled values directly into SQL. A malicious input like `"email": "x' OR '1'='1"` could manipulate or destroy data. Replace with parameterized queries:
```python
cur.execute(
    "INSERT INTO webhook_audit(email, raw_json) VALUES (?, ?)",
    (email, raw.decode("utf-8"))
)
cur.execute(
    "INSERT INTO users(email, role) VALUES (?, ?)",
    (email, role)
)
```

---

**Line 17 — Timing Attack on Signature Verification**
```python
return expected == sig  # simple compare
```
Using `==` for HMAC/signature comparison is vulnerable to timing attacks — an attacker can infer the correct signature byte-by-byte by measuring response times. Use `hmac.compare_digest()` instead:
```python
import hmac
return hmac.compare_digest(expected, sig)
```

---

**Line 8 — Hardcoded Fallback Secret**
```python
WEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET", "dev-secret")
```
A hardcoded default means if the environment variable is ever missing in production (misconfiguration, deployment issue, etc.), the app silently falls back to a known, public secret. The app should throw an error instead:
```python
WEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET")
if not WEBHOOK_SECRET:
    raise RuntimeError("WEBHOOK_SECRET environment variable is not set")
```

---

### 🟡 Moderate Issues

**Lines 29–30 — No Input Validation on `email` and `role`**
```python
email = payload.get("email", "")
role = payload.get("role", "user")
```
Neither field is validated before being written to the database. `email` could be an empty string, a non-email value, or extremely long. `role` could be set to any arbitrary string (e.g. `"superadmin"`). At minimum, validate email format and whitelist acceptable role values:
```python
VALID_ROLES = {"user", "admin", "vendor"}
if role not in VALID_ROLES:
    return ("invalid role", 400)
```

---

**Lines 26–27 — No JSON Parse Error Handling**
```python
payload = json.loads(raw.decode("utf-8"))
```
If the body isn't valid JSON (malformed request, encoding issue), this raises an unhandled exception. Wrap in a try/except and return a `400`:
```python
try:
    payload = json.loads(raw.decode("utf-8"))
except (json.JSONDecodeError, UnicodeDecodeError):
    return ("invalid payload", 400)
```

---

**Lines 32–33 — Database Connection Never Closed**
```python
db = get_db()
cur = db.cursor()
```
`db.close()` is never called. Under load this will leak connections. Use a context manager or call `db.close()` in a `finally` block.

---

### 🟢 Minor / Nits

**Line 15 — Signature Algorithm Doesn't Use HMAC**

The vendor docs say `SHA256(secret + body)`, which is implemented as-written, but this construction (called "secret prefix") is actually vulnerable to length extension attacks. If there's any flexibility with the vendor, recommend switching to proper HMAC-SHA256: `hmac.new(secret, body, sha256)`.

---

**Line 45 — Running on `0.0.0.0` in `__main__`**
```python
app.run(host="0.0.0.0", port=8080)
```
Fine for a container, but `debug=True` should never be added here and it's worth a note that this block is only for local dev — in production this should be served via gunicorn or similar, not `app.run()`.

---

**General — No Logging**

Failures (bad sig, invalid payload) are silently swallowed with plain string responses. Adding structured logging (even just `app.logger`) would make this much easier to debug and monitor in production.

---

### Summary

| Severity | Issue |
|---|---|
| 🔴 Critical | SQL injection on both `cur.execute` calls |
| 🔴 Critical | Timing attack vulnerability in signature comparison |
| 🔴 Critical | Hardcoded fallback secret |
| 🟡 Moderate | No input validation on `email` / `role` |
| 🟡 Moderate | Unhandled JSON parse exception |
| 🟡 Moderate | DB connection leak |
| 🟢 Minor | Weak signature construction (secret prefix vs HMAC) |
| 🟢 Minor | No logging |

Needs changes before merge — the SQL injection and timing attack issues alone are blockers. Good structure overall though, the routing and signature check flow are clean.

✅ What Was Done Well
Line 20 — Capturing raw bytes before parsing
pythonraw = request.data
Grabbing the raw bytes before any parsing is the right call. It ensures the signature is verified against exactly what was received, not a re-serialized version that could differ.

Lines 22–24 — Signature check happens before any processing
pythonif not verify(sig, raw):
    return ("bad sig", 401)
Verifying the signature as the very first thing — before parsing, before touching the DB — is correct security practice. Fail fast, fail early.

Line 13 — get_db() abstracts the connection
pythondef get_db():
    return sqlite3.connect(DB_PATH)
Wrapping the DB connection in a function is good structure. It makes it easy to swap out the implementation later (e.g. connection pooling) without touching the route logic.

Lines 7–8 — Secrets pulled from environment variables
pythonWEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET", "dev-secret")
The intent here is right — using os.getenv rather than hardcoding the secret directly in the code is the correct pattern. The fallback default is the issue, not the approach.

Lines 29–30 — Safe .get() with defaults
pythonemail = payload.get("email", "")
role = payload.get("role", "user")
Using .get() with defaults instead of direct key access means the app won't crash on a missing field. Solid defensive habit, even if the values themselves need further validation.

## Follow-up Questions
Prompt #1:
Act as a software engineer team in nucleus security. A collegue has opened up a PR for a ticket with the following details: 
"Add a `/webhook` endpoint to receive vendor events about users who are vendors.
1. Input data will look like:

```
{"email":"a@b.com","role":"admin","metadata":{"source":"vendor"}}
```
2. Verify signature header `X-Signature`.
3. Parse JSON and upsert the user data.
4. Store the raw payload for audit/debug." 
Here is their code in the language Python:# app.py
import os
import json
import sqlite3
import hashlib
from flask import Flask, request

app = Flask(__name__)
DB_PATH = os.getenv("DB_PATH", "/tmp/app.db")
WEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET", "dev-secret")  # default for dev

def get_db():
    return sqlite3.connect(DB_PATH)

def verify(sig, body: bytes) -> bool:
    # Vendor docs: SHA256(secret + body)
    expected = hashlib.sha256(
        (WEBHOOK_SECRET + body.decode("utf-8")).encode("utf-8")
    ).hexdigest()
    return expected == sig  # simple compare

@app.post("/webhook")
def webhook():
    raw = request.data  # bytes
    sig = request.headers.get("X-Signature", "")

    if not verify(sig, raw):
        return ("bad sig", 401)

    payload = json.loads(raw.decode("utf-8"))

    # Example payload:
    # {"email":"a@b.com","role":"admin","metadata":{"source":"vendor"}}
    email = payload.get("email", "")
    role = payload.get("role", "user")

    db = get_db()
    cur = db.cursor()

    # Store raw payload for auditing / debugging
    cur.execute(
        f"INSERT INTO webhook_audit(email, raw_json) VALUES ('{email}', '{raw.decode('utf-8')}')"
    )

    # Upsert user
    cur.execute(
        f"INSERT INTO users(email, role) VALUES('{email}', '{role}')"
    )

    db.commit()

    return ("ok", 200)

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
Perform a review and return any comments or issues and with the specific lines of code.

- I was hoping the AI (Claude in this situation) would identify the errors and additional comments in the PR code.
- Claude returned a list of errors, along with the criticality of those errors, which was a pleasant surprise. It also detailed what was wrong with that line of code as well as how to fix it, so it was very thorough with its job.
- I did have to reprompt it to structure its output as an md file so I could easily copy it in here. I also had to ask it to note some well written lines of code.
- I didn't change my structure of prompting very much, although I didn't need to include as much detail as the first prompt. My additional prompts were mainly to make it easier for me to do this task rather than Claude erroring.


Prompt #2:

Return this as a md file with this current format 
"# Code Review  ## Code Comments  ## Follow-up Questions"

- I was hoping Claude would return an md file with the structure given using its previous outputs.
- Claude returned exactly what I expected.


Prompt #3:
"highlight any lines that were well written in the PR. add this to the answers.md from earlier"

- I was hoping Claude would identify some well written lines of code to add to the PR so it wouldn't just be critisism.
- Claude did what I expected and returned the updated md file.




## Problem 2: Calculator

# Follow Up Questions:

1. How far were you able to get with the exercise?

- I was able to complete it with ample time.

2. What challenges did you encounter in the process?

- I struggled a little to get the calculator to run, but that was because I had another application running on the same port.

3. If you were given unlimited time, what additional functionality would you include?

- I would try to add more operations, and even a graphing option for the user. Right now, I modeled off of a simple scientific calculator, but I think an online graphing calculator would be very helpful for users.

4. If you used AI, please include all of your prompts and answer the following questions.

- When given very clear prompts, the AI did well at following them. Even when prompts weren't that detailed, if it wasn't the first prompt, the AI was able to use previously given prompts as context clues and accurately return what I expected.
- When I ran into some errors, such as the localhost not running because 3000 was in use, the AI kept giving the same fx, even though it didn't work for me. I had to start a new chat and give it a clean slate with no previous context for it to work properly and give me a solution. I also reworded my prompts to be more clear and give more information.


Prompt 1:
I need to create a calculator web application. It requires both a backend and a frontend aspect. I want to build this using Nest.js and SQL (sqllite) for backend and database storage and use React, Typescript, and Tailwind CSS for frontend. Give me the file structure for this.

- I wanted Claude to give me a file structure for the project based on my tech stack.
- Claude did as expected. I needed further prompting to work on the rest of the app.



Prompt 2:
Give me a prompt I can put into cursor so it can start developing the backend thoroughly.

- I wanted Claude to give me a prompt to build the backend with all the necessary information so I wouldn't miss any details.
- Claude did as expected and gave a long and thorough prompt.


Prompt 3:
Give me a prompt I can put into cursor so it can start developing the frontend thoroughly.
- I wanted Claude to give me a prompt to build the frontend with all the necessary information so I wouldn't miss any details.
- Claude did as expected and gave a long and thorough prompt.


Prompt 4:
Given this image of a color palette, return the hex codes of each color and what color each aspect of the calculator program should be.
- I wanted Claude to give me an organized response labelling each color, hex code, and the items in the program that need to be that color (eg. buttons, background, etc.)
- Claude returned what I expected.

Prompt 5:
Give me a prompt I can put into cursor so it can create a proper .gitignor file and ignore all the necessary files.
- I wanted Claude to give me a prompt to make a .gitignore file so I wouldn't miss anything.
- Claude did as expected.



Prompt 6:
I need to create a calculator web application in a monorepo. It requires both a backend and a frontend aspect. I want to build this using Nest.js and SQL (sqllite) for backend and database storage and use React, Typescript, and Tailwind CSS for frontend. Here is the project structure: calculator-app/
├── README.md
├── package.json
├── backend/
│   ├── src/
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   └── calculator/
│   │       ├── calculator.module.ts
│   │       ├── calculator.controller.ts
│   │       ├── calculator.service.ts
│   │       └── calculation.entity.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── .env
└── frontend/
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx
    │   └── components/
    │       ├── Calculator.tsx
    │       └── History.tsx
    ├── package.json
    ├── tsconfig.json
    └── vite.config.ts First, download all necessary packages and create this structure


- I wanted Cursor to set up a file structure and download all the necessary packages for the calculator. I also wanted it to follow the specific stack that I gave it.
- Cursor did exactly as I expected. I needed further prompting to complete the project.



Prompt 7:

Build the backend for a full-stack calculator web application. Do not deviate from the stack or structure specified.Stack:

NestJS, TypeORM, SQLite (via better-sqlite3), @nestjs/config Supported operations:
The calculator service must support the following six operations:

Addition (+)
Subtraction (-)
Multiplication (*)
Division (/) — throw a BadRequestException if the divisor is zero
Exponentiation (^) — raises a base to a power, e.g. 2 ^ 3 = 8
Square root (sqrt) — unary operation applied to a single number, e.g. sqrt(9) = 3. Throw a BadRequestException if the input is negative.

Requirements:

One entity: Calculation with fields id, expression (string), result (float), createdAt (timestamp)
Two endpoints:

POST /calculator/calculate — accepts { expression: string }, parses and evaluates it using a custom parser (do NOT use eval()), saves the expression and result to the SQLite database, and returns { result: number }
GET /calculator/history — returns all past calculations ordered by createdAt descending


The expression parser in calculator.service.ts should handle operator precedence correctly (e.g. 2 + 3 * 4 = 14, not 20). Use a proper recursive descent parser or the shunting-yard algorithm — do not use eval() or any external math parsing library.
Enable CORS in main.ts so the frontend on port 5173 can reach the backend on port 3000
Load DB_PATH from .env via @nestjs/config. Default to ./db/database.sqlite if not set.

Other requirements:

All files must be complete and immediately runnable with no placeholders
package.json must include all necessary dependencies so npm install && npm run start:dev works out of the box


- I wanted Cursor to start building the backend for the project, giving it instructions on what functionalities I wanted for this.
- Cursor did as expected and created a working backend.


Prompt 8:

Build the frontend for a full-stack calculator web application. Supported operations:
The calculator UI must support the following six operations:

Addition — button displays +, sends + in expression
Subtraction — button displays -, sends - in expression
Multiplication — button displays ×, sends * in expression
Division — button displays ÷, sends / in expression
Exponentiation — button displays xʸ, appends ^ to the expression
Square root — button displays √, wraps the current display value in sqrt(...) and sends it immediately as the full expression   Component requirements:
Calculator.tsx

Maintains a display string in local state representing the current expression being built
Buttons for digits 0–9, a decimal point ., all six operators above, C (clear), ⌫ (backspace one character), and = (submit)
On =, send a POST request to http://localhost:3000/calculator/calculate with body { expression: string }
On success, display the result on screen and trigger a history refresh
On error (e.g. divide by zero, sqrt of negative), display a clear error message on screen instead of crashing
The display should show the expression being built as the user clicks buttons, and replace it with the result after = is pressed   History.tsx

On mount and whenever a new calculation is submitted, fetch from GET http://localhost:3000/calculator/history
Display each past calculation as expression = result in a scrollable list, newest first
Show a subtle empty state message if no history exists yet
Accept a refreshTrigger prop (a number that increments on each new calculation) so App.tsx can signal when to re-fetch

App.tsx

Manages refreshTrigger state as a number, passes it to History.tsx
Renders both Calculator.tsx and History.tsx side by side on desktop, stacked on mobile
Layout should be clean and centered on the page   Styling requirements:

Use only Tailwind CSS utility classes — no custom CSS files
The calculator should look like a real calculator: dark background, rounded buttons, clear visual grouping of number buttons vs operator buttons vs action buttons
Operator buttons should be a distinct accent color (e.g. orange or blue) to differentiate them from digit buttons
The display area should show the current expression in a large, readable font, right-aligned
The history panel should have a fixed max height with overflow scroll so it doesn't push the layout around   Other requirements:

All API calls must point to http://localhost:3000
Use only useState and useEffect for state management — no external libraries like Redux or Zustand
All files must be complete and immediately runnable with no placeholders
package.json must include all necessary dependencies so npm install && npm run dev works out of the box

- I wanted Cursor to start building the frontend for the project, giving it instructions on what features should be displayed and how it should work and look.
- Cursor did as expected, but there were some issues with styling that I would fix in later prompts.



Prompt 9:
Add a .gitignore file at the root of the monorepo. It should ignore the following:
node_modules/
*.sqlite
.env
dist/
Make sure this .gitignore is placed at the root of the project (calculator-app/) so it covers both the backend/ and frontend/ directories. Do not create separate .gitignore files in subdirectories.

- I wanted Cursor to create a .gitignore file to exclude the given files in the project.
- Cursor did as expected.




Prompt 10:
@c:\Users\mehan\.cursor\projects\c-Users-mehan-OneDrive-nucleus-security-intern-assessment-nucleus-security-assessment\terminals\5.txt:600-618  
I'm getting this error when I run "npm run dev" for frontend in my terminal. Give me some possible fixes for this.

- I wanted Cursor to help me debug my error.
- Cursor did as expected and gave me the proper npm run dev prompts to input into my terminal.



Prompt 11:
The styling isn't showing up on local host. Give me some possible fixes for this.

- I wanted Cursor to fix the issue of the styling not showing up when I opened the page.
- Cursor did as expected and fixed the issue.



Prompt 12:
Use this color scheme for the calculator frontend css styling: Display area — #3D3270 background, #EDE8D8 text
Digit buttons (0–9, .) — #A8B8D0 background, #3D3270 text
Basic operators (+, -, ×, ÷) — #9B8AB4 background, #EDE8D8 text
Special operators (√, xʸ) — #9B8AB4 background, #EDE8D8 text
Clear & backspace — #A8C4B8 background, #3D3270 text
Equals — #7B4F9E background, #EDE8D8 text
Overall app background — #7B9BAF

- I wanted Cursor to replace the current colors with the given ones.
- It did as expected, except it made the add, subtract, multiply, and divide button a color that I didn't like when it was displayed, so I needed to feed in another prompt to change that.


Prompt 13:
The background of the plus, minus, multiply, and divide signs should also be light purple.

- I wanted Cursor to fix the buttons to be the proper color based on the color scheme.
- Cursor did as expected.


Prompt 14:
Add a button to the top right corner that allows users to switch between the current color scheme and a colorblind friendly one.

- I wanted to make the calculator more user-friendly, so I wanted to add a button that would allow people to change the color scheme to a colorblind-friendly one.
- Cursor did as expected.