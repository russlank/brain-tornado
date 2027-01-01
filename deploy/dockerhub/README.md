**Think in branches.** BrainTornado is a visual brainstorming editor that runs entirely in your browser, on computers,
phones and tablets: no account, no database, and no content that leaves your device.

![A tree of ideas about a community garden.](https://raw.githubusercontent.com/russlank/brain-tornado/v0.7.1/docs/images/application-light.png)

[Live demo](https://brain.digixoil.se/) ·
[Video](https://youtu.be/uiT_oVP4Os4) ·
[Source code](https://github.com/russlank/brain-tornado) ·
[User guide](https://github.com/russlank/brain-tornado/blob/v0.7.1/docs/user-guide.md) ·
[Deployment](https://github.com/russlank/brain-tornado/blob/v0.7.1/docs/deployment.md) ·
[Changelog](https://github.com/russlank/brain-tornado/blob/v0.7.1/CHANGELOG.md)

## Start

```sh
docker run --rm -p 127.0.0.1:8080:8080 russlank/brain-tornado:0.7.1
```

Open <http://localhost:8080>. Ctrl+C stops it.

The image only delivers the files of the application. Documents are opened and saved as files on the
device of the user, so there are no volumes, no settings and nothing to back up. For other people, put it
behind a proxy with HTTPS: only on secure pages does the browser offer recovery after a crash, installing the
application, and starting it without a connection. The server asks
nobody for a password, so protect the address in the proxy if not everybody should open it.

How to keep it running, and examples for Docker Compose, Traefik and Kubernetes, are in the
[deployment guide](https://github.com/russlank/brain-tornado/blob/v0.7.1/docs/deployment.md).

## The image

- nginx on Alpine Linux, on port 8080. It runs without root rights and works with a read-only file system.
- `/healthz` answers `ok`.
- For `linux/amd64` and `linux/arm64`. Both have the same application files; the second one has not been
  tried on real ARM hardware.

| Tag             | Meaning                                         |
| --------------- | ----------------------------------------------- |
| `0.7.1`         | This release. Use this form for an installation |
| Shorter numbers | The newest release that starts with them        |
| `latest`        | The newest release                              |

## License

[MIT](https://github.com/russlank/brain-tornado/blob/v0.7.1/LICENSE)
