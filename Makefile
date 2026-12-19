.PHONY: bootstrap zone deploy smoke key-create key-revoke

bootstrap:
	terraform -chdir=infra/bootstrap init
	terraform -chdir=infra/bootstrap apply

zone:
	scripts/deploy.sh zone

deploy:
	scripts/deploy.sh site

# The next three need a key name, for example: make key-create KEY=tester-one
# smoke also takes an optional saved copy of a revoked key: make smoke KEY=tester-one REVOKED=old.key
smoke:
	node scripts/smoke.ts "$(KEY)" $(if $(REVOKED),"$(REVOKED)")

key-create:
	node scripts/tester-keys.ts create "$(KEY)"

key-revoke:
	node scripts/tester-keys.ts revoke "$(KEY)"
