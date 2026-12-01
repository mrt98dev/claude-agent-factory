---
name: stack-laravel-php
description: 'Team conventions for Laravel / PHP: thin controllers with Service/Action classes, Form Request validation, Eloquent, Auth/Policy, migrations and testing.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Laravel & PHP conventions

Applies to backend or full-stack projects on PHP / Laravel.

- **Layering:** thin controllers; complex business logic in Service/Action classes; Form Requests for validation; API Resources for output.
- **Database & Eloquent:** every schema change through a migration; avoid N+1 with eager loading (`with`); wrap multi-table writes in `DB::transaction`.
- **Security:** Policies/Gates/Middleware for authorization; protect against SQL injection, XSS, CSRF and mass assignment (`$fillable`).
- **Verify:** run PHPUnit or Pest for critical flows, `php artisan migrate --pretend` for migrations, and Pint/PHPStan if configured.
