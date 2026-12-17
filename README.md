<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/bavrik-wordmark-en-alpha.png">
  <img src=".github/assets/bavrik-wordmark-dark.png" alt="BAVRIK" width="220">
</picture>

<a href="https://app.bavrik.ir/projects/new"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/deploy-on-bavrik-light.svg"><img src=".github/assets/deploy-on-bavrik.svg" alt="Deploy on Bavrik" height="32"></picture></a>

# Deploy on Bavrik

Deploy a Bavrik project from GitHub Actions. The action runs on Node.js 24 with zero runtime dependencies.

## Usage

Save a Bavrik workspace API token with deploy access as the GitHub Actions secret `BAVRIK_TOKEN`. Set the repository variable `BAVRIK_PROJECT_ID` to your Bavrik project ID or slug.

```yaml
name: Deploy
on:
  push:
    branches: [main]
permissions: {}
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: Bavrik-ir/deploy-action@v1
        id: bavrik
        with:
          token: ${{ secrets.BAVRIK_TOKEN }}
          project: ${{ vars.BAVRIK_PROJECT_ID }}
```

| Input | Default | Description |
| --- | --- | --- |
| `token` | Required | Workspace API token with deploy access. |
| `project` | Required | Bavrik project ID or slug. |
| `api-url` | `https://app.bavrik.ir` | Bavrik API origin. |
| `wait` | `true` | Wait until the deployment is live or has ended. Set to `false` to return as soon as Bavrik accepts the deployment. |
| `timeout-seconds` | `900` | Time limit for the trigger and any status checks. |

Read `deployment-id`, `status`, and `url` from the step outputs. The URL is empty until Bavrik provides one. A deployment that fails, is cancelled, is replaced by a newer one, or times out fails the step. The job summary shows the last status received.

Run the local mock API tests with `node --test`.

## راهنمای فارسی

<div dir="rtl">

با این اکشن می‌تونید پروژه‌تون رو مستقیم از گیت‌هاب روی باوریک دیپلوی کنید. توکن فضای کاری که دسترسی دیپلوی داره رو با اسم <code dir="ltr">BAVRIK_TOKEN</code> توی Secrets گیت‌هاب بذارید. شناسهٔ پروژه رو هم با اسم <code dir="ltr">BAVRIK_PROJECT_ID</code> توی Variables ذخیره کنید و نمونهٔ بالا رو توی ورک‌فلوتون بذارید.

اکشن تا وقتی دیپلوی آماده بشه یا خطا بده منتظر می‌مونه. اگه فقط می‌خواید دیپلوی شروع بشه، <code dir="ltr">wait: 'false'</code> بذارید. شناسه، وضعیت و لینک پروژه رو هم می‌تونید از خروجی‌های مرحله بردارید.

</div>
