#!/bin/sh
exec node --import ./tests/host/register.js --test --experimental-test-coverage --test-coverage-include="mods/**/*.js" \
  --test-coverage-lines=98 --test-coverage-branches=98 --test-coverage-functions=98 "tests/**/*.test.js"
