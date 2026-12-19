.PHONY: bootstrap zone deploy smoke key-create key-revoke

bootstrap:
	terraform -chdir=infra/bootstrap init
	terraform -chdir=infra/bootstrap apply

zone:
	scripts/deploy.sh zone

deploy:
	scripts/deploy.sh site

# The next three need a key name, for example: make key-create KEY=tester-one
smoke:
	node scripts/smoke.ts "$(KEY)"

key-create:
	node scripts/tester-keys.ts create "$(KEY)"

key-revoke:
	node scripts/tester-keys.ts revoke "$(KEY)"
