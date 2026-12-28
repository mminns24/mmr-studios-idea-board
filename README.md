# MMR Studios — Idea Board

Standalone version of the MMR Studios app. The design and functionality are retained: currently working on, four color-coded idea categories, optional due dates, search, status/category filters, contributor names, editing and deletion.

**Stack:** React + TypeScript + Vite, Supabase PostgreSQL and Supabase Auth. Deploy to GitHub Pages using the included workflow (or another static web host). The board is publicly readable; contributors must create an account and sign in. Contributors can change only their own ideas. An administrator can moderate all ideas. No service-role key or server is required.

## 1. GitHub

Create an empty repository named **mmr-studios-idea-board** in your account. Extract this ZIP and upload or commit the contents of its folder, with `package.json` at the repository root. Keep `.env.local` private.

If using Git on your own computer:

```sh
git init
git add .
git commit -m "Initial MMR Studios Supabase app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/mmr-studios-idea-board.git
git push -u origin main
```

The included workflow runs the TypeScript build and database permission tests on pushes and pull requests.

## 2. Supabase

1. The dedicated **MMR Studios** Supabase project has already been created: https://supabase.com/dashboard/project/yntzeenfmrtvfzjwazwz
2. The two migrations in `supabase/migrations/` are already applied and recorded in that project. **Do not rerun them** there. If rebuilding in a new project, run the migrations in filename order.
3. The frontend is preconfigured for this project's URL and public publishable key. To target another project, override the two VITE environment variables. Never use a service-role or secret key in the frontend.
4. Keep email/password sign-up enabled and email confirmation on. Leave anonymous sign-ins off. Configure a custom SMTP service before inviting external contributors: Supabase's built-in email service is restricted to project team addresses and has low rate limits. See <https://supabase.com/docs/guides/auth/auth-smtp>. Enable an appropriate password policy and review authentication rate limits.

## 3. Deploy with GitHub Pages (no Vercel needed)

1. Go to GitHub repository Settings → General → Danger Zone and make the repository public if using GitHub Free. The source contains only a public Supabase publishable key, not a secret/service-role key.
2. In Settings → Pages, under Build and deployment, select **GitHub Actions** as the source.
3. In Actions, choose **Publish GitHub Pages**, select Run workflow, and use the main branch. Later pushes to main automatically rebuild and publish the app. The workflow runs the permission tests and production build before publishing.
4. The expected URL is https://mminns24.github.io/mmr-studios-idea-board/ (verify the actual deployment URL in Pages settings).
5. In Supabase Authentication → URL Configuration, set **Site URL** to the actual deployed app URL, including its repository path and trailing slash, and add that exact URL to Redirect URLs. For local development, add `http://localhost:5173/` too. Configure custom SMTP for contributor email confirmation and password resets before sharing.

The frontend is already configured with the project's Supabase URL and public publishable key. Optional local environment variable overrides are described in `.env.example`. Never add a private service-role key to a browser build.

## 4. Give the studio owner moderation permissions

Create your own account in the deployed app and confirm the email. Then, in the project's SQL Editor, run the following query using the actual email you signed up with. This operation must be performed by the Supabase project administrator, never from the public website.

```sql
insert into mmr_internal.mmr_studio_admins (user_id)
select id from auth.users
where lower(email) = lower('YOUR_ACCOUNT_EMAIL')
on conflict do nothing;
```

Refresh the board. You can now edit and delete other users' ideas. Review the admin table periodically. Account emails and ownership UUIDs are not returned by the public board API.

## 5. Verify before sharing

- Open a private browser tab and verify the board loads without signing in.
- Create and verify a test contributor account. Add an idea with a category, status and optional due date; confirm it appears after refresh.
- Sign in as another test account and verify the first person's idea cannot be edited or deleted.
- Sign in as the studio owner, verify moderator access, and remove the test idea.
- The source migration does **not** copy data or user accounts from the previous ChatGPT-hosted site. Preserve that site until the new app has been tested and any existing ideas have been imported and reassigned to Supabase users.

## Development

Node.js 22.13+ is required.

```sh
npm ci
# Optional: use .env.local to override the preconfigured public project URL/key.
npm run dev
npm test
npm run build
```

The permissions test runs against an embedded PostgreSQL environment with a mock Supabase Auth schema and verifies public reads, authenticated writes, validation, contributor-only editing, and moderator access. Real Supabase email delivery, session redirects and live deployment still require the post-deployment verification in step 5.

References:
- <https://supabase.com/docs/guides/database/functions>
- <https://supabase.com/docs/guides/auth/redirect-urls>
- <https://vercel.com/docs/frameworks/frontend/vite>
