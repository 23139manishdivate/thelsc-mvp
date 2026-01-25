# Contributing to TheLSC

Welcome to the engineering team! This guide will help you set up your environment and contribute effectively.

## Critical Rules (Read First)

1. **NEVER push directly to `main`**.
    * Direct pushes to `main` trigger immediate production deployments.
    * Always create a new branch for your feature or fix.
2. **Database Migrations**:
    * Do NOT change the database schema without discussing with the lead.
    * We use Azure PostgreSQL (Production) and Local(SQLite) (Development).
3. **Performance First**:
    * Do not introduce new dependencies without approval.
    * Always verify load times locally.

---

## Local Development Setup

### 1. Prerequisites

* **Node.js 20+**
* **Python 3.11+**
* **Git**

### 2. Clone & Install

```bash
git clone https://github.com/23139manishdivate/thelsc-mvp.git
cd thelsc-mvp

# Frontend
cd frontend
npm install

# Backend
cd ../backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Environment Variables

Ask for the `.env` files. You will need:

* `frontend/.env.local`
* `backend/.env`

### 4. Running Locally

**Terminal 1 (Backend):**

```bash
cd backend
source venv/bin/activate
uvicorn src.core.server:app --reload --host 0.0.0.0 --port 8000
```

API will be at: `http://localhost:8000`
Docs at: `http://localhost:8000/docs`

**Terminal 2 (Frontend):**

```bash
cd frontend
npm run dev
```

App will be at: `http://localhost:3000`

---

## Branch Strategy

> **NEVER push directly to `main`.**

| Branch | Purpose |
| ------ | ------- |
| `main` | Production-ready code only. Protected. |
| `feature/<name>` | New features (e.g., `feature/`) |
| `fix/<name>` | Bug fixes (e.g., `fix/mobile-menu-overlap`) |
| `hotfix/<name>` | Urgent production fixes |

### Workflow

```text
main ← feature/your-feature
```

1. Always create your branch from `main`
2. Complete your work in your feature branch
3. Create a Pull Request to merge into `main`
4. After review, feature branch is merged into `main`

---

## Making Changes

### Step-by-Step

1. **Pull latest changes**

   ```bash
   git checkout main
   git pull origin main
   ```

2. **Create a new branch**

   ```bash
   git checkout -b feature/your-feature-name
   ```

3. **Make your changes**
   * Test locally before committing
   * Test on both desktop and mobile viewports

4. **Stage and commit**

   ```bash
   git add .
   git commit -m "feat: add alumni section to team page"
   ```

5. **Push your branch**

   ```bash
   git push origin feature/your-feature-name
   ```

6. **Create a Pull Request** on GitHub

---

## Code Style Guidelines

### CSS (Tailwind)

* Use Tailwind utility classes for layout and spacing
* Mobile-first approach: design for mobile, then scale up

```html
<!-- Good: Mobile-first responsive -->
<div class="px-4 md:px-8 lg:px-16">

<!-- Bad: Desktop-first -->
<div class="px-16 sm:px-4">
```

### TypeScript/Python

* Use **TypeScript** for frontend logic
* Use **Python 3.11** for backend logic
* Keep functions small and focused
* Add comments for complex logic

---

## Commit Messages

Follow the **Conventional Commits** format:

```text
<type>: <short description>
```

### Types

| Type | Use For |
| ---- | ------- |
| `feat` | New feature |
| `fix` | Bug fix |
| `style` | Formatting, missing semicolons (no code change) |
| `refactor` | Code restructuring (no feature change) |
| `docs` | Documentation changes |
| `chore` | Build tasks, dependency updates |
| `assets` | Adding/updating images or media |

### Examples

```bash
feat: add events filtering by category
fix: resolve mobile menu z-index issue
style: format team.html indentation
docs: update README with deployment steps
assets: add new sponsor logos
```

### Rules

* Keep messages under 72 characters
* Use present tense ("add" not "added")
* Use lowercase for description
* No period at the end

---

## Pull Request Process

### Before Creating a PR

* [ ] Tested on Chrome, Firefox, or any other browser
* [ ] Tested on mobile viewport (320px - 768px)
* [ ] Tested on desktop viewport (1024px+)
* [ ] No console errors
* [ ] Code follows style guidelines
* [ ] All images are optimized (WebP preferred)

### PR Template

```markdown
## What does this PR do?
Brief description of changes.

## Screenshots
[Add screenshots showing the change]

## Testing
- [ ] Desktop tested
- [ ] Mobile tested
- [ ] Cross-browser tested

## Related Issue
Fixes #issue-number (if applicable)
```

### Review Process

1. Request review
2. Address all review comments
3. Get approval before merging
4. Squash and merge into `main`

---

## Do's and Don'ts

### Do

* Test every change locally before pushing
* Follow the existing code patterns
* Ask for help when stuck
* Keep PRs small and focused (one feature per PR)
* Update documentation when adding new features
* Use the design system colors and fonts

### Don't

* Push directly to `main`
* Add external JavaScript libraries without approval
* Use inline styles (`style=""` attributes)
* Commit unoptimized large images
* Leave `console.log` statements in code
* Break existing functionality

---

## Quick Reference

### Common Commands

```bash
# Check current branch
git branch

# See all branches
git branch -a

# Switch to a branch
git checkout branch-name

# Create and switch to new branch
git checkout -b new-branch-name

# See uncommitted changes
git status

# See commit history
git log --oneline -10

# Undo unstaged changes
git checkout -- filename

# Update your branch with latest main
git checkout your-branch
git fetch origin
git merge origin/main
```

### Need Help?

* **GitHub Issues**: Create an issue for bugs or feature requests

---

**Happy Contributing!**
