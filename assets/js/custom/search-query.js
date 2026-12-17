(() => {
  const input = document.getElementById("searchInput");
  if (!input) return;
  const q = new URLSearchParams(window.location.search).get("q");
  if (!q || !q.trim()) return;

  input.value = q.trim();
  const kick = () => input.dispatchEvent(new Event("input", { bubbles: true }));

  // 搜索索引在 window.load 后异步加载；在结果出现前重试，避免早于 Fuse 初始化。
  window.addEventListener("load", () => {
    kick();
    let tries = 0;
    const timer = window.setInterval(() => {
      const hasResults = document.querySelectorAll("#searchResults .entry-link").length > 0;
      if (hasResults || tries >= 25) {
        window.clearInterval(timer);
        return;
      }
      tries += 1;
      kick();
    }, 200);
  });
})();
