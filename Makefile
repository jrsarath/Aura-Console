# Deployment helpers for the API image.
#
# ex) production-stage: make build
# ex) development-stage: make build-dev
# ex) run the API + MongoDB: docker compose up

APP_NAME = aura-ota-api
APP_NAME := $(APP_NAME)

.PHONY: build build-dev run clean up down install

# Build the container image - Development
build-dev:
	docker build -t ${APP_NAME}\
		--target development-build-stage\
		-f Dockerfile .

# Build the container image - Production
build:
	docker build -t ${APP_NAME}\
		--target production-build-stage\
		-f Dockerfile .

# Clean the container image
clean:
	docker rmi -f ${APP_NAME}

# Run the container image (the built dashboard is served from /app/apps/web/dist and must be mounted)
run:
	docker run -d -it -p 3000:3000 ${APP_NAME}

# Whole stack: API on host port 9000, MongoDB on host port 27017 (see docker-compose.yml)
up:
	docker compose up -d

down:
	docker compose down

# Install the whole workspace from the lockfile
install:
	npm ci

all: build
