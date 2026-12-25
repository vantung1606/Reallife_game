#!/bin/sh
# Runs both suites at the same time and fails if either fails.
dotnet test tests/Realm.UnitTests -c Release --no-build > /tmp/unit.log 2>&1 &
unit_pid=$!
dotnet test tests/Realm.IntegrationTests -c Release --no-build > /tmp/integration.log 2>&1
integration=$?
wait "$unit_pid"
unit=$?
grep -hE -A7 '^  Failed |^(Passed|Failed)!' /tmp/unit.log /tmp/integration.log | cut -c1-500
echo "unit=$unit integration=$integration"
[ "$unit" -eq 0 ] && [ "$integration" -eq 0 ]
