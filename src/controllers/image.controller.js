import * as service from "../services/image.service.js";

export async function upload(req, res) {
  res.status(201).json(await service.saveImage(req.headers["content-type"], req.body));
}

export async function show(req, res) {
  const { type, data } = await service.getImage(req.params.id);
  // A new photo always gets a new address, so browsers can keep this one.
  res.set({
    "Content-Type": type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  res.send(data);
}
