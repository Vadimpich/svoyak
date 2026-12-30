.PHONY: run build test

run: build
	@./svoyak

build: dist/index.html
	go build -trimpath -o svoyak .

test: dist/index.html
	go test ./...

# Go embeds dist, so build the interface before compiling or testing the server.
dist/index.html: node_modules/.svoyak-deps index.html vite.config.js $(shell find src public)
	npm run build

node_modules/.svoyak-deps: package.json package-lock.json
	npm ci --include=dev --no-audit --no-fund
	@touch $@
