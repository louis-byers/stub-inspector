.PHONY: key-create key-revoke

# Both need a key name, for example: make key-create KEY=tester-one
key-create:
	node scripts/tester-keys.ts create "$(KEY)"

key-revoke:
	node scripts/tester-keys.ts revoke "$(KEY)"
