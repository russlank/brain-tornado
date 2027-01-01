# Running and deploying

There are several ways to run BrainTornado, on your own computer or on a server for other people. Whichever you
choose, the server only delivers files. The application runs in the browser, and documents stay on the device
of the user:

```mermaid
flowchart LR
    Server["Any web server<br/>the container image, or your own"] -->|"files of the application"| Page
    subgraph Device["Device of the user"]
        Page["BrainTornado<br/>in the browser"] <-->|"save and open"| Files["Your documents<br/>as files"]
        Page <-->|"unsaved work, colors"| Storage["Storage of<br/>the browser"]
    end
```

An installation therefore needs no database, no volumes and no backup. The [server example](../examples/server/README.md)
for developers, which keeps documents, is not meant to be installed anywhere.

- [Which way to choose](#which-way-to-choose)
- [On your own computer](#on-your-own-computer)
- [For other people](#for-other-people)
- [Docker Compose](#docker-compose)
- [Kubernetes](#kubernetes)
- [Any web host](#any-web-host)
- [Previews of links](#previews-of-links)
- [The image](#the-image)
- [When something does not work](#when-something-does-not-work)

## Which way to choose

| You have                                       | Use                                                        | Address                 |
| ---------------------------------------------- | ---------------------------------------------------------- | ----------------------- |
| Docker on your computer                        | [The finished image](#with-the-finished-image)             | <http://localhost:8080> |
| Docker and the source, or your own changes     | [An image from the source](#with-an-image-from-the-source) | <http://localhost:8080> |
| Node.js and the source                         | [The source](#from-the-source-without-docker)              | <http://localhost:5173> |
| Python, or another small web server            | [The downloaded files](#with-the-downloaded-files)         | <http://localhost:8080> |
| A computer or server that should always run it | [Docker Compose](#docker-compose)                          | yours                   |
| A server with Traefik                          | [Docker Compose behind Traefik](#behind-traefik)           | yours                   |
| A Kubernetes cluster                           | [Kubernetes](#kubernetes)                                  | yours                   |
| Web space, or a web server                     | [Any web host](#any-web-host)                              | yours                   |

## On your own computer

### With the finished image

The image is [russlank/brain-tornado](https://hub.docker.com/r/russlank/brain-tornado) on Docker Hub. **The
first version there is 0.2.0.** Until it is published, [build the image yourself](#with-an-image-from-the-source).

```sh
docker run --rm -p 127.0.0.1:8080:8080 russlank/brain-tornado
```

Open <http://localhost:8080>. Ctrl+C in the terminal stops it, and nothing is left behind. `127.0.0.1` means that
only this computer reaches it.

To keep it running in the background instead:

```sh
docker run -d --name brain-tornado -p 127.0.0.1:8080:8080 russlank/brain-tornado
docker stop brain-tornado     # and later: docker start brain-tornado
docker rm -f brain-tornado    # remove it; your saved files are not affected
```

Docker keeps using the image that it has once downloaded. `docker pull russlank/brain-tornado` gets the newest
one; then remove the container and start it again.

### With an image from the source

This needs only Docker and Git. Node.js runs inside the build.

```sh
git clone https://github.com/russlank/brain-tornado.git
cd brain-tornado
docker build -f deploy/docker/Dockerfile -t brain-tornado:local .
docker run --rm -p 127.0.0.1:8080:8080 brain-tornado:local
```

Open <http://localhost:8080>. After a change of the source, run the last two commands again.

### From the source, without Docker

This needs Node.js 24, or 26 and later.

```sh
git clone https://github.com/russlank/brain-tornado.git
cd brain-tornado
npm ci
npm run dev
```

Open the address that it prints, normally <http://localhost:5173>. The page follows every change of the source,
which is made for development. To run the finished application, exactly as it is delivered to users:

```sh
npm run build      # writes it to dist/app/
npm run preview    # serves it at http://localhost:4173
```

`npm run dev -- --port 8090` and `npm run preview -- --port 8090` use another port. The
[developer guide](development.md) goes on from here.

### With the downloaded files

Download `brain-tornado-app-<version>.tar.gz` from the
[releases](https://github.com/russlank/brain-tornado/releases). Any web server will do, for example the one in
Python:

```sh
tar xzf brain-tornado-app-<version>.tar.gz
python3 -m http.server 8080 --bind 127.0.0.1 --directory brain-tornado-app-<version>
```

Open <http://localhost:8080>. Do not open `index.html` directly from the disk: Chrome and similar browsers refuse
to load the program from there, and show only empty bars.

### One address, one memory

The browser keeps [unsaved work](user-guide.md#unsaved-work-and-recovery) and your choice of colors separately
for each address, and another port is another address. Save your work before you change from one way to
another. Files that you saved can be opened everywhere.

## For other people

- **Use HTTPS.** Only on HTTPS pages and localhost do browsers offer
  [recovery after a crash](user-guide.md#unsaved-work-and-recovery) and
  [saving into the same file](user-guide.md#files), [installing](user-guide.md#install-it-like-a-program) and starting
  without a connection.
- **There is no login.** Everybody who reaches the address can use the application, but nobody can see the
  documents of others. If only some people should open it, let your proxy ask for a password.
- **Name the version**, as the examples below do. Then you decide when it changes.

### New versions, and going back

Browsers keep the files of the application, so that it starts without a connection. After an upgrade, open pages notice
the new version within an hour and [offer it to the user](user-guide.md#new-versions). You need to do nothing.

Going back to an older version works the same way, **but not to a version before 0.4.0**. Those cannot replace the files
in the browsers, which then keep showing the newer version. Each user would have to delete the data of the site in the
browser. That also deletes [recovery copies](user-guide.md#unsaved-work-and-recovery), so save first.

Versions 0.5.0, 0.6.0 and 0.6.1 open each other's documents. Going back to 0.4.0 is possible too, but it cannot open documents that contain
[references](user-guide.md#refer-to-another-idea). It says so and changes nothing. Without references, they still open.

If a proxy asks for a password, the check for a new version may fail until the user has logged in again. The application
keeps working meanwhile.

## Docker Compose

The files are in [deploy/compose](../deploy/compose). They add what a lasting installation should have: a
restart after a reboot, a read-only file system, limits for memory and logs.

```sh
cd deploy/compose
cp .env.example .env
docker compose up -d
```

Open <http://localhost:8080>. All settings are in `.env`, and the file explains each: the version, the port, and
who can reach it.

| To                  | Do this                                                               |
| ------------------- | --------------------------------------------------------------------- |
| See whether it runs | `docker compose ps`, which should say "healthy"                       |
| Read the log        | `docker compose logs`                                                 |
| Upgrade, or go back | Change `BRAIN_TORNADO_VERSION` in `.env`, then `docker compose up -d` |
| Remove it           | `docker compose down`                                                 |

### Behind Traefik

This is for a server on which Traefik already runs. In `.env`, remove the `#` before these lines and set
your host name:

```sh
COMPOSE_FILE=compose.yaml:compose.traefik.yaml
BRAIN_TORNADO_HOST=ideas.example.com
```

```mermaid
flowchart LR
    Browser -->|"HTTPS<br/>your host name"| Traefik["Traefik<br/>certificate"]
    subgraph Network["Docker network of Traefik"]
        Traefik -->|port 8080| App["BrainTornado<br/>no port of its own"]
    end
```

The names of the network, the entry point and the certificate resolver have to be those of your Traefik.

### Built from the source

```sh
COMPOSE_FILE=compose.yaml:compose.build.yaml
BRAIN_TORNADO_IMAGE=brain-tornado
BRAIN_TORNADO_VERSION=local
```

With these lines in `.env`, `docker compose up -d --build` builds the image from your checkout.

## Kubernetes

The example uses [Kustomize](https://kustomize.io), which is part of `kubectl`:

```text
deploy/kubernetes/
├── base/                 what is the same everywhere
└── overlays/example/     one installation: host name, version, certificate
```

```mermaid
flowchart LR
    Browser -->|HTTPS| Ingress[Ingress<br/>your host name]
    Ingress --> Service[Service]
    Service --> Pod["Pod<br/>nginx with the files"]
    Pod -.->|blocked by the network policy| Out[Other servers]
```

1. Copy `overlays/example` and change the places marked with `<-` in its `kustomization.yaml`: the host name,
   the version, the ingress controller and the issuer of the certificate. The example fits
   [k3s](https://k3s.io) with [cert-manager](https://cert-manager.io).
2. Look at the result with `kubectl kustomize .`
3. Check with `kubectl config current-context` that you are in the right cluster, then install it:

   ```sh
   kubectl apply -k .
   kubectl -n brain-tornado rollout status deployment/brain-tornado
   ```

To upgrade or to go back, change `newTag` and apply again. `kubectl delete -k .` removes everything,
including the namespace.

The pod meets the strictest security profile of Kubernetes, `restricted`. The number of replicas can be raised
freely, because the pods share nothing.

## Any web host

Download `brain-tornado-app-<version>.tar.gz` from the
[releases](https://github.com/russlank/brain-tornado/releases), unpack it and copy the content of the folder, or
build the same files with `npm run build` and copy `dist/app/`. It works from any path. Two rules are worth setting:

| Path       | Header                                               | Why                                                                                                  |
| ---------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/assets/` | `Cache-Control: public, max-age=31536000, immutable` | The names contain a hash, so the content never changes                                               |
| the rest   | `Cache-Control: no-cache`                            | The browser then notices a new version. This matters most for `service-worker.js` and `version.json` |

[deploy/docker/nginx.conf](../deploy/docker/nginx.conf) does this for nginx. It also has a Content Security
Policy that forbids the page to load or run anything from elsewhere.

## Previews of links

When somebody sends the address in a chat, most chats show a title, a sentence and a picture:

![The logo of BrainTornado beside a tree of ideas.](../src/app/link-preview.jpg)

The chat fetches them from your server, so it must be able to reach the address without a password. Many chats also
need the full address of the picture. **The container image fills it in by itself**, from the address of the request.
The proxy has to pass on the host name and `X-Forwarded-Proto`, which Traefik does.

On [any web host](#any-web-host), write it into `index.html` yourself, if you want the picture. Look for `og:image`:

```html
<meta property="og:image" content="https://ideas.example.com/assets/link-preview-….jpg" />
```

Keep the name of the file as it is. Chats remember a preview for some time, so a change may not show at once.

## The image

- The files are built with Node.js and delivered by nginx on Alpine Linux, on port 8080. Node.js is not in the
  finished image.
- It runs as user 101, without root rights, and works with a read-only file system if `/tmp` can be written.
- `/healthz` answers `ok` for health checks.
- The help of the application (F1) shows the version and the commit of the image. If you build it yourself, add
  `--build-arg CI_COMMIT_SHA="$(git rev-parse HEAD)"` to see the commit there.
- It is made for `linux/amd64` and `linux/arm64`. The second one has not been tried on real ARM hardware.

`npm run test:image` builds the image, starts it with the Compose example and runs the browser tests of the
application against it.

## When something does not work

| What you see                                  | What helps                                                                                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "port is already allocated"                   | Another program uses the port. Take another one, such as `-p 127.0.0.1:8090:8080`; in Compose, set `BRAIN_TORNADO_PORT`                                       |
| Docker does not find `russlank/brain-tornado` | It is not published before version 0.2.0. [Build the image](#with-an-image-from-the-source)                                                                   |
| Other computers cannot open the page          | `127.0.0.1` keeps them out on purpose. Read [For other people](#for-other-people), then set `BRAIN_TORNADO_BIND` in Compose, or better use a proxy with HTTPS |
| Only empty bars, or an empty page             | `index.html` was opened from the disk, or files are missing on the web host. The console of the browser names them                                            |
| The old version after an upgrade              | Press F1, choose "Check for updates", then reload. If that does not help, the web host sends the wrong [headers](#any-web-host)                               |
| The newer version after going back            | Versions before 0.4.0 cannot replace it. See [New versions, and going back](#new-versions-and-going-back)                                                     |
| `npm ci` complains about the engine           | Node.js is too old. `node --version` should say 24, or 26 and later                                                                                           |
| No question about unsaved work after a crash  | The page has no HTTPS, or it is [another address](#one-address-one-memory)                                                                                    |
