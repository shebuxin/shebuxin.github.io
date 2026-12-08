# Buxin She | Academic Website

Source for Buxin She’s bilingual academic website, built with Jekyll and hosted on GitHub Pages.

[English homepage](https://shebuxin.github.io/) · [中文主页](https://shebuxin.github.io/zh/) · [Research](https://shebuxin.github.io/research/) · [Publications](https://shebuxin.github.io/publications/) · [Teaching](https://shebuxin.github.io/teaching/)

## Local preview

Use the Ruby and Node.js versions in [`.ruby-version`](.ruby-version) and [`.node-version`](.node-version). Run these commands from the repository root.

```sh
gem install bundler -v 2.6.9
bundle config set --local path vendor/bundle
bundle install
npm ci
npm run build:js
bundle exec jekyll serve --host 127.0.0.1 --config _config.yml,_config.dev.yml
```

Open [localhost:4000](http://localhost:4000/).

## Editing and maintenance

Pages live in [`_pages/`](_pages/), with Chinese mirrors under [`_pages/zh/`](_pages/zh/). Keep matching permalinks under `/zh/` for the language switch. Both publication pages use [`_pages/publications.md`](_pages/publications.md) as the source for entries.

See the [maintenance guide](docs/site-maintenance.md) for publishing, course assets, and analytics, and the [CI workflow](.github/workflows/ci.yml) for build and test commands.

[MIT License](LICENSE)
