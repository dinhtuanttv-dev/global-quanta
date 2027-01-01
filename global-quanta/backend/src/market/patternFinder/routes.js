export function mountFinder(router, getMarketRuntime, handle, verifyUser) {
  router.use("/pattern-finder", (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!getMarketRuntime().finder) return res.status(404).json({ error: "Bộ quét chưa bật" });
    next();
  });
  router.get(
    "/pattern-finder/status",
    handle(async (req, res) => res.json(getMarketRuntime().finder.status())),
  );
  const finderQuery = (rt, q) => {
    if (
      (q?.where === "history" && !rt.features.finderHistory) ||
      (q?.mode === "advanced" && !rt.features.finderAdvanced)
    )
      throw Object.assign(new Error("Chế độ chưa bật"), { statusCode: 403 });
    return q;
  };
  router.get(
    "/pattern-finder/tomorrow",
    handle(async (req, res) => {
      const rt = getMarketRuntime();
      if (!rt.features.finderNext) return res.status(404).json({ error: "Diễn tập phiên mai chưa bật" });
      await verifyUser(req.headers.authorization);
      const { raw, controls, ...result } = await rt.finder.tomorrow();
      res.json(result);
    }),
  );
  router.post(
    "/pattern-finder/catalog",
    handle(async (req, res) => {
      const user = await verifyUser(req.headers.authorization);
      res.json(await getMarketRuntime().finder.catalog(req.body?.scope, { user }));
    }),
  );
  router.post(
    "/pattern-finder/search",
    handle(async (req, res) => {
      const user = await verifyUser(req.headers.authorization);
      const rt = getMarketRuntime(),
        gone = new AbortController();
      // Người dùng bỏ trang hoặc bấm Hủy: lượt chưa chạy thì không chạy nữa.
      res.on("close", () => !res.writableEnded && gone.abort());
      const { all, covered, ...result } = await rt.finder.scan(finderQuery(rt, req.body), { user, signal: gone.signal });
      if (!gone.signal.aborted) res.json(result);
    }),
  );
  router.get(
    "/pattern-finder/saved",
    handle(async (req, res) => {
      const user = await verifyUser(req.headers.authorization);
      res.json(await getMarketRuntime().finder.saved(user));
    }),
  );
  router.post(
    "/pattern-finder/saved",
    handle(async (req, res) => {
      const user = await verifyUser(req.headers.authorization),
        rt = getMarketRuntime();
      finderQuery(rt, req.body?.query);
      res.json(await rt.finder.save(user, { ...req.body, watch: rt.features.finderWatch && req.body?.watch }));
    }),
  );
}
