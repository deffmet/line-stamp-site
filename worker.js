// ★あなただけの秘密の閲覧パスワード（好きな半角英数字に変えてください）
const ADMIN_KEY = "dF20180223";
const FIREBASE_API_KEY = "AIzaSyBQsOsgY6DFzSNb0-3Wv14pqk6KlgcOvfc";
const FIREBASE_PROJECT_ID = "line-stamp-service-35bfe";

export class OnlineCounter {
  constructor(state, env) {
    this.state = state;
    this.sessions = new Set();
  }

  async fetch(request) {
    const url = new URL(request.url);

    // 1. お問い合わせデータの保存（POST /api/contact）
    if (request.method === "POST" && url.pathname === "/api/contact") {
      const data = await request.json();
      const list = (await this.state.storage.get("inquiries")) || [];
      list.unshift({
        id: Date.now(),
        date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
        name: String(data.name || "").slice(0, 100),
        subject: String(data.subject || "").slice(0, 100),
        message: String(data.message || "").slice(0, 2000),
      });
      await this.state.storage.put("inquiries", list.slice(0, 100));
        return new Response(
          JSON.stringify({ ok: true, user: { uid, email, username: finalUsername, role: finalRole, idToken: idToken, refreshToken: fbData.refreshToken } }),
          { headers: { "Content-Type": "application/json" } }
        );


    }

    // 2. 管理者用：お問い合わせ一覧の取得（GET /api/inquiries）
    if (request.method === "GET" && url.pathname === "/api/inquiries") {
      if (url.searchParams.get("key") !== ADMIN_KEY) {
        return new Response("Unauthorized", { status: 401 });
      }
      const list = (await this.state.storage.get("inquiries")) || [];
      return new Response(JSON.stringify(list), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // 3. 会員情報の保存（POST /api/save-user）
    if (request.method === "POST" && url.pathname === "/api/save-user") {
      const data = await request.json();
      const users = (await this.state.storage.get("users")) || [];
      const filtered = users.filter((u) => u.uid !== data.uid);
      filtered.unshift({
        uid: data.uid,
        date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
        username: String(data.username || "").slice(0, 50),
        role: String(data.role || ""),
        email: String(data.email || "").slice(0, 100),
      });
      await this.state.storage.put("users", filtered.slice(0, 1000));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    // 3-9. 仮登録保存（記号禁止・重複ブロック・10分有効トークン発行）
    if (request.method === "POST" && url.pathname === "/api/register") {
      const body = await request.json().catch(() => ({}));
      const cleanName = String(body.username || "").trim();
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      const rawPass = String(body.password || "");

      if (!cleanName || cleanName.length < 2 || cleanName.length > 20 || !/^[a-zA-Z0-9ぁ-んァ-ヶ一-龠々ー]+$/.test(cleanName)) {
        return new Response(JSON.stringify({
          ok: false,
          error: "ユーザー名は2〜20文字の日本語・英数字のみ使用できます（@・.・,・_ などの記号やスペースは使えません）"
        }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return new Response(JSON.stringify({ ok: false, error: "正しいメールアドレスを入力してください" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (rawPass.length < 6) {
        return new Response(JSON.stringify({ ok: false, error: "パスワードは6文字以上で入力してください" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const users = (await this.state.storage.get("users")) || [];
      if (users.some((u) => String(u.username || "").toLowerCase() === cleanName.toLowerCase())) {
        return new Response(JSON.stringify({ ok: false, error: "このユーザー名はすでに使用されています。別の名前にしてください" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (users.some((u) => String(u.email || "").toLowerCase() === cleanEmail)) {
        return new Response(JSON.stringify({ ok: false, error: "このメールアドレスはすでに登録されています" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const token = crypto.randomUUID().replace(/-/g, "");
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await this.state.storage.put("pending_reg_" + token, {
        token,
        expiresAt,
        username: cleanName,
        email: cleanEmail,
        password: rawPass,
        role: String(body.role || "both"),
      });

      const verifyUrl = "https" + "://hookupstickers.com" + "/verify-email?token=" + token;
      return new Response(JSON.stringify({ ok: true, verifyUrl: verifyUrl }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // 3-9B. 10分有効メール認証トークン検証API（POST /api/verify-email）
    if (request.method === "POST" && url.pathname === "/api/verify-email") {
      const body = await request.json().catch(() => ({}));
      const token = String(body.token || "").replace(/[^a-zA-Z0-9]/g, "");
      if (!token) {
        return new Response(JSON.stringify({ ok: false, error: "無効な認証リンクです。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const pending = await this.state.storage.get("pending_reg_" + token);
      if (!pending) {
        return new Response(JSON.stringify({ ok: false, error: "この認証リンクはすでに使用済みか、存在しません。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (Date.now() > Number(pending.expiresAt || 0)) {
        await this.state.storage.delete("pending_reg_" + token);
        return new Response(JSON.stringify({ ok: false, error: "認証リンクの有効期限（10分）が切れました。最初から新規登録をやり直してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      let users = (await this.state.storage.get("users")) || [];
      if (users.some((u) => String(u.username || "").toLowerCase() === pending.username.toLowerCase())) {
        await this.state.storage.delete("pending_reg_" + token);
        return new Response(JSON.stringify({ ok: false, error: "タッチの差で同じユーザー名が登録されました。別の名前で再登録してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (users.some((u) => String(u.email || "").toLowerCase() === pending.email.toLowerCase())) {
        await this.state.storage.delete("pending_reg_" + token);
        return new Response(JSON.stringify({ ok: false, error: "このメールアドレスはすでに本登録済みです。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const newUser = {
        uid: "U" + Date.now(),
        username: pending.username,
        email: pending.email,
        password: pending.password,
        role: pending.role || "both",
        createdAt: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
      };
      users.unshift(newUser);
      await this.state.storage.put("users", users);
      await this.state.storage.delete("pending_reg_" + token);

      const safeUser = { uid: newUser.uid, username: newUser.username, email: newUser.email, role: newUser.role };
      return new Response(JSON.stringify({ ok: true, user: safeUser }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // 3-9C. メール認証本登録会員のログイン照合API（POST /api/login）
    if (request.method === "POST" && url.pathname === "/api/login") {
      const body = await request.json().catch(() => ({}));
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      const rawPass = String(body.password || "");
      const storedUsers = (await this.state.storage.get("users")) || [];
      const matched = storedUsers.find(
        (u) => String(u.email || "").toLowerCase() === cleanEmail && u.password === rawPass
      );
      if (matched) {
        return new Response(JSON.stringify({
          ok: true,
          user: { uid: matched.uid, username: matched.username, email: matched.email, role: matched.role }
        }), { headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ ok: false, notLocal: true }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    // 3-9D. パスワード再設定トークン発行API（POST /api/forgot-password-token）
    if (request.method === "POST" && url.pathname === "/api/forgot-password-token") {
      const body = await request.json().catch(() => ({}));
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return new Response(JSON.stringify({ ok: false, error: "正しいメールアドレスを入力してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const users = (await this.state.storage.get("users")) || [];
      const targetUser = users.find((u) => String(u.email || "").toLowerCase() === cleanEmail);
      if (!targetUser) {
        // セキュリティ上、未登録でもフロント側には送信完了として扱うためのフラグを返す
        return new Response(JSON.stringify({ ok: true, notFound: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      const token = crypto.randomUUID().replace(/-/g, "");
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await this.state.storage.put("pwd_reset_" + token, {
        token,
        expiresAt,
        uid: targetUser.uid,
        email: targetUser.email,
        username: targetUser.username,
      });

      const resetUrl = "https" + "://hookupstickers.com" + "/reset-password?token=" + token;
      return new Response(JSON.stringify({
        ok: true,
        resetUrl: resetUrl,
        username: targetUser.username,
        email: targetUser.email,
      }), { headers: { "Content-Type": "application/json" } });
    }

    // 3-9E. パスワード再設定実行API（POST /api/reset-password）
    if (request.method === "POST" && url.pathname === "/api/reset-password") {
      const body = await request.json().catch(() => ({}));
      const token = String(body.token || "").replace(/[^a-zA-Z0-9]/g, "");
      const newPass = String(body.newPassword || "");

      if (!token) {
        return new Response(JSON.stringify({ ok: false, error: "無効な再設定リンクです。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (newPass.length < 6) {
        return new Response(JSON.stringify({ ok: false, error: "新しいパスワードは6文字以上で入力してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const resetData = await this.state.storage.get("pwd_reset_" + token);
      if (!resetData) {
        return new Response(JSON.stringify({ ok: false, error: "この再設定リンクはすでに使用済みか、無効です。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (Date.now() > Number(resetData.expiresAt || 0)) {
        await this.state.storage.delete("pwd_reset_" + token);
        return new Response(JSON.stringify({ ok: false, error: "再設定リンクの有効期限（10分）が切れました。もう一度最初からやり直してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      let users = (await this.state.storage.get("users")) || [];
      const idx = users.findIndex((u) => String(u.email || "").toLowerCase() === String(resetData.email || "").toLowerCase());
      if (idx === -1) {
        await this.state.storage.delete("pwd_reset_" + token);
        return new Response(JSON.stringify({ ok: false, error: "該当する会員データが見つかりません。" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      users[idx].password = newPass;
      await this.state.storage.put("users", users);
      await this.state.storage.delete("pwd_reset_" + token);

      return new Response(JSON.stringify({ ok: true, username: users[idx].username }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // 4. 管理者用：会員一覧の取得（GET /api/users）
    if (request.method === "GET" && url.pathname === "/api/users") {
      if (url.searchParams.get("key") !== ADMIN_KEY) {
        return new Response("Unauthorized", { status: 401 });
      }
      const users = (await this.state.storage.get("users")) || [];
      return new Response(JSON.stringify(users), {
        headers: { "Content-Type": "application/json" },
      });
    }

        // 4-1. 管理者用：会員データの削除（POST /api/delete-user）
    if (request.method === "POST" && url.pathname === "/api/delete-user") {
      const body = await request.json().catch(() => ({}));
      if (body.key !== ADMIN_KEY) {
        return new Response("Unauthorized", { status: 401 });
      }
      const users = (await this.state.storage.get("users")) || [];
      const updated = users.filter((u) => u.uid !== body.uid);
      await this.state.storage.put("users", updated);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }


    // 4-2. レート制限チェック（POST /api/rate-limit）
    if (request.method === "POST" && url.pathname === "/api/rate-limit") {
      const { ip } = await request.json();
      const now = Date.now();
      const key = "rate_" + ip;
      const record = (await this.state.storage.get(key)) || { count: 0, resetAt: now + 60000 };
      if (now > record.resetAt) {
        record.count = 1;
        record.resetAt = now + 60000;
      } else {
        record.count += 1;
      }
      await this.state.storage.put(key, record);
      if (record.count > 5) {
        return new Response("Too Many Requests", { status: 429 });
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    // 4-3. 最新ショート動画のタップ数カウント・取得・リセット（/api/video-tap）
    if (url.pathname === "/api/video-tap") {
      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        if (body.action === "reset") {
          if (body.key !== ADMIN_KEY) {
            return new Response("Unauthorized", { status: 401 });
          }
          const resetDate = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
          await this.state.storage.put("video_taps", { count: 0, resetAt: resetDate });
          return new Response(JSON.stringify({ ok: true, count: 0, resetAt: resetDate }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        const current = (await this.state.storage.get("video_taps")) || { count: 0, resetAt: "初期状態" };
        current.count = (current.count || 0) + 1;
        await this.state.storage.put("video_taps", current);
        return new Response(JSON.stringify({ ok: true, count: current.count }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (request.method === "GET") {
        if (url.searchParams.get("key") !== ADMIN_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }
        const current = (await this.state.storage.get("video_taps")) || { count: 0, resetAt: "初期状態" };
        return new Response(JSON.stringify(current), {
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    // 4-4. ショート動画掲載データ・キュー自動切り替え・クリック計測API
        // 4-4B. 年別・月別 売上台帳取得API（管理者専用）
    if (url.pathname === "/api/sales-ledger") {
      if (url.searchParams.get("key") !== ADMIN_KEY) {
        return new Response("Unauthorized", { status: 401 });
      }
      const sales = (await this.state.storage.get("sales_ledger")) || [];
      return new Response(JSON.stringify(sales), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.pathname === "/api/short-ads") {
      // アクティブ掲載枠の期限（7日間）＆クリック上限チェック＆自動バトンタッチ関数
      const syncShortAdQueue = async () => {
        let list = (await this.state.storage.get("short_ads")) || [];
        const now = Date.now();
        const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
        let changed = false;

        // 1. 現在掲載中（approved）の期限切れ・上限到達チェック
        let activeAd = list.find((item) => item.status === "approved");
        if (activeAd) {
          const startedAt = Number(activeAd.startedAt || now);
          if (!activeAd.startedAt) {
            activeAd.startedAt = now;
            changed = true;
          }
          const isExpired = (now - startedAt) >= SEVEN_DAYS_MS;
          const isMaxed = Number(activeAd.clicks || 0) >= Number(activeAd.limit || 1000);
             if (isExpired || isMaxed) {
          activeAd.status = "completed";
          activeAd.endedReason = isMaxed ? "クリック上限達成" : "有効期限（30日）満了";
          activeAd.endedDate = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
          if (!activeAd.endMailQueued && activeAd.email) {
            activeAd.endMailQueued = true;
            const mailQ = (await this.state.storage.get("pending_ad_emails")) || [];
            mailQ.push({
              type: "completed",
              email: activeAd.email,
              username: activeAd.username || "会員",
              title: activeAd.title || "",
              clicks: Number(activeAd.clicks || 0),
              limit: Number(activeAd.limit || 1000),
              endedReason: activeAd.endedReason,
              endedDate: activeAd.endedDate,
            });
            await this.state.storage.put("pending_ad_emails", mailQ);
          }
          activeAd = null;
          changed = true;
        }
      }

      // 2. 掲載中が空なら、決済済みの予約（queued）の中から一番古いものを自動移行
      if (!activeAd) {
        const queuedList = list
          .filter((item) => item.status === "queued")
          .sort((a, b) => Number(a.paidAt || a.id) - Number(b.paidAt || b.id));
        if (queuedList.length > 0) {
          const nextAd = queuedList[0];
          nextAd.status = "approved";
          nextAd.clicks = 0;
          nextAd.startedAt = now;
          nextAd.startedDate = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
          if (!nextAd.startMailQueued && nextAd.email) {
            nextAd.startMailQueued = true;
            const mailQ = (await this.state.storage.get("pending_ad_emails")) || [];
            mailQ.push({
              type: "started",
              email: nextAd.email,
              username: nextAd.username || "会員",
              title: nextAd.title || "",
              limit: Number(nextAd.limit || 1000),
              startedDate: nextAd.startedDate,
            });
            await this.state.storage.put("pending_ad_emails", mailQ);
          }
          activeAd = nextAd;
          changed = true;
        }
      }


        if (changed) {
          await this.state.storage.put("short_ads", list);
        }
        return { list, activeAd };
      };

      // ★決済完了時に年別・月別の売上台帳（sales_ledger）へ永久記録する関数
      const recordSaleEntry = async (adItem) => {
        if (!adItem || adItem.saleRecorded) return;
        const now = new Date();
        const jstStr = now.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
        const jstParts = new Intl.DateTimeFormat("ja-JP", {
          timeZone: "Asia/Tokyo",
          year: "numeric",
          month: "numeric",
          day: "numeric",
        }).formatToParts(now);
        const year = Number(jstParts.find((p) => p.type === "year")?.value || 2026);
        const month = Number(jstParts.find((p) => p.type === "month")?.value || 1);
        const amount = Math.round(Number(adItem.limit || 1000) * 0.1);
        const stripeFee = Math.round(amount * 0.036);
        const netAmount = amount - stripeFee;

        let sales = (await this.state.storage.get("sales_ledger")) || [];
        if (sales.some((s) => String(s.adId) === String(adItem.id))) return;

        sales.unshift({
          saleId: "SALE_" + Date.now(),
          adId: String(adItem.id),
          date: jstStr,
          year: year,
          month: month,
          amount: amount,
          stripeFee: stripeFee,
          netAmount: netAmount,
          limit: Number(adItem.limit || 1000),
          title: String(adItem.title || ""),
          uid: String(adItem.uid || ""),
          username: String(adItem.username || ""),
        });
        adItem.saleRecorded = true;
        await this.state.storage.put("sales_ledger", sales);
      };

      
      if (request.method === "GET") {
        try {
          const { list, activeAd } = await syncShortAdQueue();
          const mode = url.searchParams.get("mode");
          const uid = url.searchParams.get("uid");

          const PLAN_URLS = {
            "1000": "https://buy.stripe.com/cNicMZ6pz1pf9tb3YR1VK06",
            "3000": "https://buy.stripe.com/4gM5kx3dn6JzcFn2UN1VK01",
            "5000": "https://buy.stripe.com/4gM5kx3dn6JzcFn2UN1VK01",
            "10000": "https://buy.stripe.com/7sYcMZ5lv1pf34NgLD1VK05",
            "50000": "",
            "100000": "",
          };

          // MP4動画ストリーミング配信
          if (mode === "video") {
            const vidId = url.searchParams.get("id");
            const chunkCount = Number((await this.state.storage.get("short_ad_chunks_" + vidId)) || 0);
            let fullDataUrl = "";
            if (chunkCount > 0) {
              const parts = await Promise.all(
                Array.from({ length: chunkCount }, (_, i) => this.state.storage.get(`short_ad_vid_${vidId}_${i}`))
              );
              fullDataUrl = parts.join("");
            } else {
              fullDataUrl = (await this.state.storage.get("short_ad_video_" + vidId)) || "";
            }
            if (!fullDataUrl.startsWith("data:video/mp4")) {
              return new Response("Not Found", { status: 404 });
            }
            const b64 = fullDataUrl.split(",") [1]|| "";
            const binStr = atob(b64);
            const bytes = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
            return new Response(bytes, {
              headers: { "Content-Type": "video/mp4", "Cache-Control": "public, max-age=3600" },
            });
          }

          // トップページ表示用
          if (mode === "active") {
            if (!activeAd) return new Response(JSON.stringify(null), { headers: { "Content-Type": "application/json" } });
            return new Response(JSON.stringify({
              ...activeAd,
              videoData: "/api/short-ads?mode=video&id=" + activeAd.id
            }), {
              headers: { "Content-Type": "application/json" },
            });
          }

          // 会員ごとの履歴取得（stripeUrl 自動補完付き）
          if (uid) {
            const safeList = Array.isArray(list) ? list : [];
            const myAds = safeList
              .filter((item) => item && String(item.uid) === String(uid))
              .map((item) => ({
                ...item,
                stripeUrl: item.stripeUrl || PLAN_URLS[String(item.limit || "1000")] || "",
              }));
            return new Response(JSON.stringify(myAds), { headers: { "Content-Type": "application/json" } });
          }

          if (url.searchParams.get("key") !== ADMIN_KEY) {
            return new Response("Unauthorized", { status: 401 });
          }
          return new Response(JSON.stringify(Array.isArray(list) ? list : []), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          return new Response(JSON.stringify({ ok: false, error: err.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      }


      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        let list = (await this.state.storage.get("short_ads")) || [];

        // 1クリック（0.1円）カウント（1端末1日1回ボット対策付き）
        if (body.action === "click") {
          const targetId = String(body.id || "");
          const deviceId = String(body.deviceId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
          if (!targetId || !deviceId || deviceId.length < 8) {
            return new Response(JSON.stringify({ ok: false }), { status: 400 });
          }
          const todayJst = new Date().toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
          const clickKey = "adclk_" + targetId + "_" + deviceId + "_" + todayJst;
          const alreadyClicked = await this.state.storage.get(clickKey);
          const target = list.find((item) => String(item.id) === targetId && item.status === "approved");
          if (target && !alreadyClicked) {
            target.clicks = Number(target.clicks || 0) + 1;
            await this.state.storage.put(clickKey, 1);
            await this.state.storage.put("short_ads", list);
          }
          await syncShortAdQueue();
          return new Response(JSON.stringify({ ok: true, clicks: target ? target.clicks : 0 }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        // ★テスト専用：管理画面からクリック数を任意の数値に即時指定
        if (body.action === "set_test_clicks") {
          if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
          const target = list.find((item) => String(item.id) === String(body.id));
          if (target) {
            target.clicks = Math.max(0, Math.floor(Number(body.clicks || 0)));
            await this.state.storage.put("short_ads", list);
            await syncShortAdQueue();
          }
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }
       
                // ★Stripe決済完了後の全自動承認（リダイレクト戻り・Webhook共通）
        if (body.action === "auto_paid") {
          const targetId = String(body.id || "");
          const uid = String(body.uid || "");
          let target = targetId
            ? list.find((item) => String(item.id) === targetId && item.status === "payment_pending")
            : null;
          if (!target && uid) {
            target = list.find((item) => String(item.uid) === uid && item.status === "payment_pending");
          }
          if (target) {
            target.status = "queued";
                     await recordSaleEntry(target);

            target.paidAt = Date.now();
            target.clicks = 0;
            target.rejectReason = "";
            target.reviewedAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
            await this.state.storage.put("short_ads", list);
            await syncShortAdQueue();
            return new Response(JSON.stringify({ ok: true, approvedId: target.id }), {
              headers: { "Content-Type": "application/json" },
            });
          }
          return new Response(JSON.stringify({ ok: false, reason: "no_pending_payment" }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        // ステータス更新（承諾・決済完了・テスト決済完了・不許可）
        if (body.action === "set_status") {
          if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
          const target = list.find((item) => String(item.id) === String(body.id));
          if (target) {
            // ★上限クリック数（カテゴリー）ごとの事前設定 Stripe 決済URL
      const STRIPE_PLAN_URLS = {
        "1000": "https://buy.stripe.com/3cI28laFP4Br0WFbrj1VK02",
        "3000": "https://buy.stripe.com/cNicMZ6pz1pf9tb3YR1VK06",
        "5000": "https://buy.stripe.com/4gM5kx3dn6JzcFn2UN1VK01",
        "10000": "https://buy.stripe.com/7sYcMZ5lv1pf34NgLD1VK05",
        "50000": "https://stripe.com",
        "100000": "https://stripe.com",
      };


         if (body.status === "paid" || body.status === "approved") {
           target.status = "queued";
           target.paidAt = Date.now();
           target.clicks = 0;
           target.rejectReason = "";
           if (!body.isTest) {
             await recordSaleEntry(target);
           }
         }
 else if (body.status === "payment_pending") {
              target.status = "payment_pending";
              target.stripeUrl = STRIPE_PLAN_URLS[String(target.limit || "1000")] || "";
      
            }else {
              target.status = "rejected";
              target.rejectReason = String(body.reason || "").slice(0, 200);
            }
            target.reviewedAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
            await this.state.storage.put("short_ads", list);
            await syncShortAdQueue();
          }
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }



        // 申請削除（動画データも同時削除）
        if (body.action === "delete") {
          if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
          const delId = String(body.id);
          list = list.filter((item) => String(item.id) !== delId);
          await this.state.storage.delete("short_ad_video_" + delId);
          const cCount = Number((await this.state.storage.get("short_ad_chunks_" + delId)) || 0);
          for (let i = 0; i < cCount; i++) {
            await this.state.storage.delete(`short_ad_vid_${delId}_${i}`);
          }
          await this.state.storage.delete("short_ad_chunks_" + delId);
          await this.state.storage.put("short_ads", list);
          await syncShortAdQueue();
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }

        // 新規申し込み（最大25MB・720×1280px MP4動画をチャンク分割保存）
        if (!body.uid || !body.title || !body.url) {
          return new Response(JSON.stringify({ ok: false, error: "必須項目が不足しています" }), { status: 400 });
        }
        const videoBase64 = String(body.videoData || "");
        if (!videoBase64.startsWith("data:video/mp4") || videoBase64.length > 36000000) {
          return new Response(JSON.stringify({ ok: false, error: "MP4動画は25MB以内の720×1280pxファイルのみ対応しています" }), { status: 400 });
        }

        const newId = Date.now();
        const CHUNK_SIZE = 900000;
        const totalChunks = Math.ceil(videoBase64.length / CHUNK_SIZE);
        for (let i = 0; i < totalChunks; i++) {
          await this.state.storage.put(`short_ad_vid_${newId}_${i}`, videoBase64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
        }
        await this.state.storage.put("short_ad_chunks_" + newId, totalChunks);

        const newItem = {
          id: newId,
          date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
          uid: String(body.uid),
          username: String(body.username || ""),
          email: String(body.email || ""),
          title: String(body.title).slice(0, 60),
          limit: Number(body.limit || 1000),
          url: String(body.url).slice(0, 300),
          mp4Info: String(body.mp4Info || "720×1280px MP4"),
          status: "pending",
          rejectReason: "",
          clicks: 0,
        };
        list.unshift(newItem);
        await this.state.storage.put("short_ads", list.slice(0, 300));
        return new Response(JSON.stringify({ ok: true, item: newItem }), { headers: { "Content-Type": "application/json" } });
      }
    }
    // 4-4C. 掲載開始・終了メールキューの取り出し（内部用）
    if (request.method === "POST" && url.pathname === "/api/pop-ad-emails") {
      const mailQ = (await this.state.storage.get("pending_ad_emails")) || [];
      if (mailQ.length > 0) {
        await this.state.storage.delete("pending_ad_emails");
      }
      return new Response(JSON.stringify(mailQ), { headers: { "Content-Type": "application/json" } });
    }


    // 4-5. 企画依頼アイデアの保存・取得・削除（/api/plan-requests）
    if (url.pathname === "/api/plan-requests") {
      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        let list = (await this.state.storage.get("plan_requests")) || [];
        if (body.action === "delete") {
          if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
          list = list.filter((i) => String(i.id) !== String(body.id));
          await this.state.storage.put("plan_requests", list);
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }
        list.unshift({
          id: Date.now(),
          date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
          theme: String(body.theme || "").slice(0, 120),
          target: String(body.target || "").slice(0, 150),
          detail: String(body.detail || "").slice(0, 1500),
          sender: String(body.sender || "匿名").slice(0, 50),
          email: String(body.email || "").trim().slice(0, 120),
        });
        await this.state.storage.put("plan_requests", list.slice(0, 300));
        return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
      }
      if (request.method === "GET") {
        if (url.searchParams.get("key") !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
        const list = (await this.state.storage.get("plan_requests")) || [];
        return new Response(JSON.stringify(list), { headers: { "Content-Type": "application/json" } });
      }
    }

         // 4-6. 会員イラスト投稿・編集・削除・検索・乱数キャッシュAPI（完全軽量インデックス＆個別キー分散保存）
    // 4-6. 会員イラスト投稿・編集・削除・検索・乱数キャッシュAPI
    if (
      url.pathname === "/api/illusts" ||
      url.pathname === "/api/illusts/recent" ||
      url.pathname === "/api/illusts/interact"
    ) {
      const now = Date.now();
      const validImg = (s) => String(s).startsWith("data:image/") || String(s) === "/Non_file.jpg";

      // メタ配列から必要な件数だけメイン画像を並列復元するヘルパー
      const attachMainImages = async (metaList, limitCount) => {
        const sliced = metaList.slice(0, limitCount);
        const items = await Promise.all(
          sliced.map(async (m) => {
            const full = await this.state.storage.get("illust_item_" + m.id);
            return full ? { ...m, mainImage: full.mainImage } : null;
          })
        );
        return items.filter(Boolean);
      };
      // ★閲覧数（1端末1日1回）＆いいね（手動トグル式・取り消し対応）API
      if (url.pathname === "/api/illusts/interact" && request.method === "POST") {
        try {
          const body = await request.json();
          const targetId = String(body.id || "");
          const action = String(body.action || "");
          const deviceId = String(body.deviceId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);

          if (!targetId || !deviceId || deviceId.length < 8) {
            return new Response(JSON.stringify({ ok: false, error: "不正なリクエストです" }), { status: 400 });
          }

          const fullItem = await this.state.storage.get("illust_item_" + targetId);
          if (!fullItem) {
            return new Response(JSON.stringify({ ok: false, error: "作品が見つかりません" }), { status: 404 });
          }

          fullItem.views = Number(fullItem.views || 0);
          fullItem.likes = Number(fullItem.likes || 0);

          if (action === "view") {
            const todayJst = new Date().toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
            const viewKey = "v_" + targetId + "_" + deviceId + "_" + todayJst;
            const alreadyViewed = await this.state.storage.get(viewKey);
            if (!alreadyViewed) {
              fullItem.views += 1;
              await this.state.storage.put(viewKey, 1);
              await this.state.storage.put("illust_item_" + targetId, fullItem);
            }
            const likeKey = "l_" + targetId + "_" + deviceId;
            const liked = Boolean(await this.state.storage.get(likeKey));
            return new Response(JSON.stringify({ ok: true, views: fullItem.views, likes: fullItem.likes, liked: liked }), {
              headers: { "Content-Type": "application/json" },
            });
          }

          if (action === "like") {
            const likeKey = "l_" + targetId + "_" + deviceId;
            const alreadyLiked = await this.state.storage.get(likeKey);
            let liked = false;
            if (alreadyLiked) {
              fullItem.likes = Math.max(0, fullItem.likes - 1);
              await this.state.storage.delete(likeKey);
              liked = false;
            } else {
              fullItem.likes += 1;
              await this.state.storage.put(likeKey, 1);
              liked = true;
            }
            await this.state.storage.put("illust_item_" + targetId, fullItem);
            return new Response(JSON.stringify({ ok: true, views: fullItem.views, likes: fullItem.likes, liked: liked }), {
              headers: { "Content-Type": "application/json" },
            });
          }

          return new Response(JSON.stringify({ ok: false }), { status: 400 });
        } catch (err) {
          return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
        }
      }

      // A. トップページ新着用（30分 or 60分の50%サイコロ乱数キャッシュ）
      if (url.pathname === "/api/illusts/recent" && request.method === "GET") {
        let cache = await this.state.storage.get("recent_illust_cache");
        if (!cache || now >= cache.nextUpdateAt) {
          const indexList = (await this.state.storage.get("illust_index")) || [];
          const withImgs = await attachMainImages(indexList, 5);
          const intervalMs = Math.random() < 0.5 ? 30 * 60 * 1000 : 60 * 60 * 1000;
          cache = { items: withImgs, updatedAt: now, nextUpdateAt: now + intervalMs };
          await this.state.storage.put("recent_illust_cache", cache);
        }
        return new Response(JSON.stringify(cache), {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
        });
      }

      // B. 一覧・検索・詳細・会員別取得（GET）
      if (request.method === "GET") {
        const id = url.searchParams.get("id");
        if (id) {
          const item = await this.state.storage.get("illust_item_" + id);
          return new Response(JSON.stringify(item || null), {
            headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
          });
        }

        const indexList = (await this.state.storage.get("illust_index")) || [];
        const author = url.searchParams.get("author");
        if (author) {
          const filteredAuthor = indexList.filter((i) => i.username === author);
          const withImgs = await attachMainImages(filteredAuthor, 50);
          return new Response(JSON.stringify(withImgs), { headers: { "Content-Type": "application/json" } });
        }

        const q = (url.searchParams.get("q") || "").slice(0, 60).toLowerCase().trim();
        const tag = (url.searchParams.get("tag") || "").slice(0, 40).replace(/^#/, "").toLowerCase().trim();
        const sort = url.searchParams.get("sort") || "newest";

        let filtered = indexList.filter((item) => {
          const matchQ = !q ||
            (item.title && item.title.toLowerCase().includes(q)) ||
            (item.username && item.username.toLowerCase().includes(q)) ||
            (item.tags && item.tags.some((t) => t.toLowerCase().includes(q)));
          const matchTag = !tag || (item.tags && item.tags.some((t) => t.toLowerCase() === tag));
          return matchQ && matchTag;
        });

        if (sort === "oldest") filtered = filtered.slice().reverse();
        const withImgs = await attachMainImages(filtered, 60);
        return new Response(JSON.stringify(withImgs), {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=30" },
        });
      }

      // C. 新規投稿・本人編集・削除（POST）
      if (request.method === "POST") {
        try {
          const body = await request.json();
          if (body.trap && String(body.trap).trim() !== "") {
            return new Response(JSON.stringify({ ok: false, error: "不正アクセスを検知しました" }), { status: 403 });
          }

          let indexList = (await this.state.storage.get("illust_index")) || [];

          if (body.action === "admin_delete") {
            if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
            indexList = indexList.filter((i) => String(i.id) !== String(body.id));
            await this.state.storage.put("illust_index", indexList);
            await this.state.storage.delete("illust_item_" + body.id);
            await this.state.storage.delete("recent_illust_cache");
            return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
          }

          if (body.action === "user_delete") {
            const target = indexList.find((i) => String(i.id) === String(body.id));
            if (!target || target.uid !== String(body.uid)) {
              return new Response(JSON.stringify({ ok: false, error: "削除権限がありません" }), { status: 403 });
            }
            indexList = indexList.filter((i) => String(i.id) !== String(body.id));
            await this.state.storage.put("illust_index", indexList);
            await this.state.storage.delete("illust_item_" + body.id);
            await this.state.storage.delete("recent_illust_cache");
            return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
          }

          const uid = String(body.uid || "");
          if (!uid) return new Response(JSON.stringify({ ok: false, error: "ログインが必要です" }), { status: 401 });

          const cleanTitle = String(body.title || "").trim().slice(0, 60);
          const cleanDesc = String(body.description || "").trim().slice(0, 1000);
          const rawTags = Array.isArray(body.tags) ? body.tags : String(body.tags || "").split(/[\s,、#＃]+/);
          const cleanTags = [...new Set(rawTags.map((t) => String(t).replace(/^[#＃]+/, "").trim().slice(0, 25)).filter(Boolean))].slice(0, 10);

          if (body.action === "edit") {
            const fullItem = await this.state.storage.get("illust_item_" + body.id);
            if (!fullItem || fullItem.uid !== uid) {
              return new Response(JSON.stringify({ ok: false, error: "編集権限がありません" }), { status: 403 });
            }
            if (!cleanTitle) return new Response(JSON.stringify({ ok: false, error: "タイトルは必須です" }), { status: 400 });
            fullItem.title = cleanTitle;
            fullItem.description = cleanDesc;
            fullItem.tags = cleanTags;
            if (body.mainImage && String(body.mainImage).startsWith("data:image/")) {
              fullItem.mainImage = String(body.mainImage);
            }
            if (Array.isArray(body.subImages)) {
              fullItem.subImages = body.subImages.filter(validImg).slice(0, 3);
            }
            await this.state.storage.put("illust_item_" + body.id, fullItem);

            const idxItem = indexList.find((i) => String(i.id) === String(body.id));
            if (idxItem) {
              idxItem.title = cleanTitle;
              idxItem.tags = cleanTags;
              await this.state.storage.put("illust_index", indexList);
            }
            await this.state.storage.delete("recent_illust_cache");
            return new Response(JSON.stringify({ ok: true, id: fullItem.id }), { headers: { "Content-Type": "application/json" } });
          }

          if (!cleanTitle || !body.mainImage || !String(body.mainImage).startsWith("data:image/")) {
            return new Response(JSON.stringify({ ok: false, error: "タイトルとメイン画像は必須です" }), { status: 400 });
          }

          const newId = now;
          const safeSubs = Array.isArray(body.subImages)
            ? body.subImages.filter(validImg).slice(0, 3)
            : ["/Non_file.jpg", "/Non_file.jpg", "/Non_file.jpg"];

          const itemObj = {
            id: newId,
            date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
            uid: uid,
            username: String(body.username || "").slice(0, 40),
            title: cleanTitle,
            description: cleanDesc,
            tags: cleanTags,
            mainImage: String(body.mainImage),
            subImages: safeSubs,
            adSlot: Math.floor(Math.random() * 3),
          };

          await this.state.storage.put("illust_item_" + newId, itemObj);
          indexList.unshift({
            id: newId,
            date: itemObj.date,
            uid: uid,
            username: itemObj.username,
            title: cleanTitle,
            tags: cleanTags,
          });
          await this.state.storage.put("illust_index", indexList.slice(0, 300));
          await this.state.storage.delete("recent_illust_cache");
          return new Response(JSON.stringify({ ok: true, id: newId }), { headers: { "Content-Type": "application/json" } });
        } catch (err) {
          return new Response(JSON.stringify({ ok: false, error: "サーバーエラー: " + err.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      }
    }
    // 4-7. LINEスタンプURL申請・審査・取り下げAPI（/api/illusts/stamp-url）
    if (url.pathname === "/api/illusts/stamp-url" && request.method === "POST") {
      try {
        const body = await request.json();
        const action = String(body.action || "");
        const illustId = String(body.illustId || "");
        const fullItem = await this.state.storage.get("illust_item_" + illustId);
        let urlLogs = (await this.state.storage.get("stamp_url_logs")) || [];

        const isValidLineUrl = (u) => {
          const s = String(u || "").trim();
          return /^https:\/\/(store\.line\.me\/stickershop\/product\/|line\.me\/S\/sticker\/)[a-zA-Z0-9_\-\/\?\=\&\%]+$/i.test(s);
        };

        // 会員本人による申請
        if (action === "apply") {
          if (!fullItem || fullItem.uid !== String(body.uid)) {
            return new Response(JSON.stringify({ ok: false, error: "申請権限がありません" }), { status: 403 });
          }
          const cleanUrl = String(body.stampUrl || "").trim().slice(0, 300);
          if (!isValidLineUrl(cleanUrl)) {
            return new Response(JSON.stringify({ ok: false, error: "LINEスタンプ公式購入ページのURLのみ申請可能です" }), { status: 400 });
          }
          fullItem.stampUrl = cleanUrl;
          fullItem.stampUrlStatus = "pending";
          fullItem.stampUrlUpdatedAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
          await this.state.storage.put("illust_item_" + illustId, fullItem);

          urlLogs = urlLogs.filter((l) => String(l.illustId) !== illustId);
          urlLogs.unshift({
            id: Date.now(),
            date: fullItem.stampUrlUpdatedAt,
            illustId: illustId,
            illustTitle: fullItem.title,
            uid: fullItem.uid,
            username: fullItem.username,
            stampUrl: cleanUrl,
            status: "pending",
            note: "新規・再申請"
          });
          await this.state.storage.put("stamp_url_logs", urlLogs.slice(0, 1000));
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }

        // 会員本人による取り下げ
        if (action === "withdraw") {
          if (!fullItem || fullItem.uid !== String(body.uid)) {
            return new Response(JSON.stringify({ ok: false, error: "操作権限がありません" }), { status: 403 });
          }
          const prevUrl = fullItem.stampUrl || "";
          fullItem.stampUrl = "";
          fullItem.stampUrlStatus = "withdrawn";
          fullItem.stampUrlUpdatedAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
          await this.state.storage.put("illust_item_" + illustId, fullItem);

          const log = urlLogs.find((l) => String(l.illustId) === illustId);
          if (log) {
            log.status = "withdrawn";
            log.note = "⚠️ 本人により取り下げ（" + fullItem.stampUrlUpdatedAt + "）";
          } else {
            urlLogs.unshift({
              id: Date.now(),
              date: fullItem.stampUrlUpdatedAt,
              illustId: illustId,
              illustTitle: fullItem.title,
              uid: fullItem.uid,
              username: fullItem.username,
              stampUrl: prevUrl,
              status: "withdrawn",
              note: "⚠️ 本人により取り下げ"
            });
          }
          await this.state.storage.put("stamp_url_logs", urlLogs.slice(0, 1000));
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }

        // 運営による承認・不承認・ログ削除
        if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });

        if (action === "review") {
          const decision = body.decision === "approved" ? "approved" : "rejected";
          if (fullItem) {
            fullItem.stampUrlStatus = decision;
            if (decision === "rejected") fullItem.stampUrl = "";
            await this.state.storage.put("illust_item_" + illustId, fullItem);
          }
          const log = urlLogs.find((l) => String(l.illustId) === illustId);
          if (log) {
            log.status = decision;
            log.note = decision === "approved" ? "✅ 運営承認済み" : "❌ 運営不承認";
          }
          await this.state.storage.put("stamp_url_logs", urlLogs);
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }

        if (action === "delete_log") {
          urlLogs = urlLogs.filter((l) => String(l.illustId) !== illustId);
          if (fullItem) {
            fullItem.stampUrl = "";
            fullItem.stampUrlStatus = "";
            await this.state.storage.put("illust_item_" + illustId, fullItem);
          }
          await this.state.storage.put("stamp_url_logs", urlLogs);
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
      }
    }

    // 4-8. イラスト違反通報の保存・一覧・削除API（/api/illusts/report）
    if (url.pathname === "/api/illusts/report") {
      if (request.method === "GET") {
        if (url.searchParams.get("key") !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
        const list = (await this.state.storage.get("illust_reports")) || [];
        return new Response(JSON.stringify(list), { headers: { "Content-Type": "application/json" } });
      }
      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        let list = (await this.state.storage.get("illust_reports")) || [];

        if (body.action === "delete_report") {
          if (body.key !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
          list = list.filter((r) => String(r.id) !== String(body.id));
          await this.state.storage.put("illust_reports", list);
          return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
        }
             if (!body.illustId || !body.category || !body.detail) {
       return new Response(JSON.stringify({ ok: false, error: "必須項目が不足しています" }), { status: 400 });
     }


        const reportObj = {
          id: Date.now(),
          date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
          illustId: String(body.illustId || ""),
          illustTitle: String(body.illustTitle || "").slice(0, 80),
          targetUid: String(body.targetUid || "不明"),
          targetUsername: String(body.targetUsername || "不明"),
          reporterUid: String(body.reporterUid || "未ログイン（ゲスト）"),
          reporterUsername: String(body.reporterUsername || "ゲスト"),
          reporterEmail: String(body.reporterEmail || "").trim().slice(0, 120),
          category: String(body.category || "").slice(0, 50),
          detail: String(body.detail || "").slice(0, 1000),
        };
        list.unshift(reportObj);
        await this.state.storage.put("illust_reports", list.slice(0, 1000));
        return new Response(JSON.stringify({ ok: true, report: reportObj }), { headers: { "Content-Type": "application/json" } });
      }
    }

    if (url.pathname === "/api/stamp-url-logs" && request.method === "GET") {
      if (url.searchParams.get("key") !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
      const logs = (await this.state.storage.get("stamp_url_logs")) || [];
      return new Response(JSON.stringify(logs), { headers: { "Content-Type": "application/json" } });
    }


    // 5. リアルタイム閲覧人数（WebSocket）
    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair);

    server.accept();
    this.sessions.add(server);
    this.broadcastCount();

    server.addEventListener("close", () => {
      this.sessions.delete(server);
      this.broadcastCount();
    });
    server.addEventListener("error", () => {
      this.sessions.delete(server);
      this.broadcastCount();
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  broadcastCount() {
    const count = this.sessions.size;
    for (const session of this.sessions) {
      try {
        session.send(String(count));
      } catch (e) {
        this.sessions.delete(session);
      }
    }
  }
}

export default {
  async fetch(request, env, ctx) {

    const url = new URL(request.url);
    const id = env.ONLINE_COUNTER.idFromName("global-room");
    const stub = env.ONLINE_COUNTER.get(id);
        // ★企画依頼の保存＆控えメール自動送信（POST /api/plan-requests）
    if (request.method === "POST" && url.pathname === "/api/plan-requests") {
      const body = await request.json().catch(() => ({}));
      const saveRes = await stub.fetch(new Request(request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }));
      if (saveRes.ok && !body.action) {
        const reqEmail = String(body.email || "").trim();
        const senderName = String(body.sender || "匿名").slice(0, 50);
        const themeText = String(body.theme || "").slice(0, 120);
        const targetText = String(body.target || "").slice(0, 150);
        const detailText = String(body.detail || "").slice(0, 1500);
        if (reqEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reqEmail) && env && env.RESEND_API_KEY) {
          await fetch("https" + "://api." + "resend.com" + "/emails", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "HookupStickers <noreply@hookupstickers.com>",
              to: [reqEmail],
              subject: "【HookupStickers】企画依頼を受け付けました（送信内容の控え）",
              text: `${senderName} 様\n\nHookupStickers へ企画アイデア・ご依頼をお送りいただきありがとうございます。\n以下の内容で受け付けました（送信内容の控え）。\n\n■ お名前：${senderName}\n■ 企画テーマ：${themeText}\n■ 希望スタンプ・対象：${targetText}\n■ 企画詳細：\n${detailText}\n\n※いただいたアイデアは今後の動画制作の参考にさせていただきます。\n※このメールは送信専用アドレスから自動送信されています。\n\nHookupStickers 運営`,
            }),
          }).catch(() => {});
        }
      }
      return saveRes;
    }
      // ★ショート動画の審査通過（催促）・掲載開始・掲載終了メールの統合自動送信
    if (url.pathname.startsWith("/api/short-ads")) {
      let bodyClone = null;
      if (request.method === "POST") {
        bodyClone = await request.clone().json().catch(() => null);
      }
      const res = await stub.fetch(request);

      if (env && env.RESEND_API_KEY) {
        // 1. 運営が「承諾（payment_pending）」した瞬間のお支払い催促メール
        if (
          res.ok &&
          bodyClone &&
          bodyClone.action === "set_status" &&
          bodyClone.status === "payment_pending" &&
          bodyClone.key === ADMIN_KEY
        ) {
          try {
            const listRes = await stub.fetch(new Request("https" + "://dummy/api/short-ads?key=" + encodeURIComponent(ADMIN_KEY)));
            const allAds = await listRes.json().catch(() => []);
            const target = Array.isArray(allAds) ? allAds.find((a) => String(a.id) === String(bodyClone.id)) : null;
            if (target && target.email) {
              const feeYen = Math.round(Number(target.limit || 1000) * 0.1);
              const adPageUrl = "https" + "://hookupstickers.com" + "/short_ad.html";
              const payLink = target.stripeUrl || "";
              await fetch("https" + "://api." + "resend.com" + "/emails", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${env.RESEND_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: "HookupStickers <noreply@hookupstickers.com>",
                  to: [target.email],
                  subject: "【HookupStickers】ショート動画の審査を通過しました（お支払い手続きのご案内）",
                  text: `${target.username} 様\n\nいつも HookupStickers をご利用いただきありがとうございます。\nご申請いただいたショート動画の審査が完了し、承認されました。\n\n■ 動画タイトル：${target.title}\n■ プラン：上限 ${Number(target.limit || 1000).toLocaleString()}クリックまで（${feeYen.toLocaleString()}円・税込）\n■ 申請ID：${target.id}\n\n下記ページより決済を完了いただくと、自動的にトップページ掲載（または予約待ち）へ反映されます。\n\n▼ 会員専用・掲載管理ページ\n${adPageUrl}\n${payLink ? `\n▼ 直接お支払いリンク（Stripe）\n${payLink}?prefilled_email=${encodeURIComponent(target.email)}\n` : ""}\n※お支払いが完了するまで掲載は開始されませんのでご注意ください。\n\nHookupStickers 運営`,
                }),
              }).catch(() => {});
            }
          } catch (e) {}
        }

        // 2. 予約からの「掲載開始」および上限達成による「掲載終了」の自動報告メール
        try {
          const popRes = await stub.fetch(new Request("https" + "://dummy/api/pop-ad-emails", { method: "POST" }));
          const mailList = await popRes.json().catch(() => []);
          if (Array.isArray(mailList) && mailList.length > 0) {
            const adPageUrl = "https" + "://hookupstickers.com" + "/short_ad.html";
            for (const m of mailList) {
              if (!m || !m.email) continue;
              const isStarted = m.type === "started";
              const subject = isStarted
                ? "【HookupStickers】ご予約中のショート動画の掲載が開始されました"
                : "【HookupStickers】ショート動画の掲載が終了いたしました（実績ご報告）";

              const text = isStarted
                ? `${m.username} 様\n\nいつも HookupStickers をご利用いただきありがとうございます。\nご予約いただいていたショート動画の掲載順番が到来し、トップページでの掲載が開始されました。\n\n■ 動画タイトル：${m.title}\n■ 目標クリック数：${Number(m.limit || 1000).toLocaleString()} クリックまで\n■ 掲載開始日時：${m.startedDate}\n\n現在のクリック数や掲載状況は、下記の会員専用ページよりいつでもご確認いただけます。\n\n▼ 会員専用・掲載管理ページ\n${adPageUrl}\n\nHookupStickers 運営`
                : `${m.username} 様\n\nいつも HookupStickers をご利用いただきありがとうございます。\n掲載中のショート動画が規定条件に達したため、掲載を終了いたしました。\n\n■ 動画タイトル：${m.title}\n■ 終了理由：${m.endedReason}\n■ 実績クリック数：${Number(m.clicks || 0).toLocaleString()} / ${Number(m.limit || 1000).toLocaleString()} クリック\n■ 掲載終了日時：${m.endedDate}\n\nこのたびはご利用いただき誠にありがとうございました。\n再度動画の掲載をご希望の際は、下記ページよりいつでも新規お申し込みいただけます。\n\n▼ ショート動画掲載・再申し込みページ\n${adPageUrl}\n\nHookupStickers 運営`;

              await fetch("https" + "://api." + "resend.com" + "/emails", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${env.RESEND_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: "HookupStickers <noreply@hookupstickers.com>",
                  to: [m.email],
                  subject: subject,
                  text: text,
                }),
              }).catch(() => {});
            }
          }
        } catch (e) {}
      }

      return res;
    }

    // ★新規仮登録メール送信（POST /api/register）
    if (request.method === "POST" && url.pathname === "/api/register") {
      const body = await request.json().catch(() => ({}));
      if (body.trap && String(body.trap).trim() !== "") {
        return new Response(JSON.stringify({ ok: false, error: "不正なアクセスを検知しました。" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }
      const res = await stub.fetch(new Request(request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }));
      const data = await res.json().catch(() => ({ ok: false, error: "登録処理エラー" }));
      if (!res.ok || !data.ok) {
        return new Response(JSON.stringify(data), { status: res.status || 400, headers: { "Content-Type": "application/json" } });
      }

      if (env && env.RESEND_API_KEY && data.verifyUrl) {
        const cleanName = String(body.username || "").trim();
        const cleanEmail = String(body.email || "").trim().toLowerCase();
        const mailRes = await fetch("https" + "://api." + "resend.com" + "/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "HookupStickers <noreply@hookupstickers.com>",
            to: [cleanEmail],
            subject: "【HookupStickers】本登録を完了してください（有効期限：10分）",
            text: `${cleanName} 様\n\nHookupStickers への仮登録ありがとうございます。\n以下の認証リンクをクリックして、本登録を完了してください。\n\n▼ 本登録完了リンク（発行から10分間のみ有効）\n${data.verifyUrl}\n\n※10分を過ぎるとリンクは無効になりますので、その場合は最初から新規登録を行ってください。\n※このメールに心当たりがない場合は破棄してください。\n\nHookupStickers 運営`,
          }),
        });
        if (!mailRes.ok) {
          return new Response(JSON.stringify({ ok: false, error: "確認メールの送信に失敗しました。メールアドレスをご確認ください。" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      }

      return new Response(JSON.stringify({
        ok: true,
        pendingVerify: true,
        message: "確認メールを送信しました！10分以内にメール内のリンクをクリックして登録を完了してください。"
      }), { headers: { "Content-Type": "application/json" } });
    }

    // ★認証リンククリック時の完了ページ（/verify-email）
    if (url.pathname === "/verify-email") {
      const token = String(url.searchParams.get("token") || "").replace(/[^a-zA-Z0-9]/g, "");
      let result = { ok: false, error: "認証処理に失敗しました。" };
      try {
        const verifyRes = await stub.fetch(new Request("https" + "://dummy/api/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: token }),
        }));
        const txt = await verifyRes.text();
        result = JSON.parse(txt);
      } catch (e) {
        result = { ok: false, error: "認証リンクが無効または期限切れです。" };
      }

      const isOk = Boolean(result && result.ok && result.user);
      const safeName = isOk ? String(result.user.username || "").replace(/</g, "&lt;") : "";
      const safeUserJson = isOk ? JSON.stringify(JSON.stringify(result.user)) : '""';
      const safeErr = String((result && result.error) || "認証リンクが無効または期限切れです。").replace(/</g, "&lt;");

      const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>会員登録認証 | HookupStickers</title>
  <style>
    body { font-family: sans-serif; background: #fff8f0; color: #3e2723; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 16px; }
    .box { background: #fff; border: 2px solid ${isOk ? "#2e7d32" : "#c62828"}; border-radius: 16px; padding: 28px 22px; max-width: 440px; width: 100%; text-align: center; box-shadow: 0 4px 16px rgba(0,0,0,0.08); }
    .btn { display: inline-block; margin-top: 18px; background: #e65100; color: #fff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 999px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="box">
    ${isOk ? `
      <div style="font-size:40px;margin-bottom:8px;">✅</div>
      <h1 style="margin:0 0 10px;font-size:20px;color:#2e7d32;">登録されました。</h1>
      <p style="font-size:14px;line-height:1.6;"><strong>${safeName}</strong> 様、メールアドレスの認証が完了し、本登録が確定しました！</p>
      <a href="/index.html" class="btn">トップページへ移動して始める →</a>
      <script>
        try { localStorage.setItem("site_user", ${safeUserJson}); } catch (e) {}
      </script>
    ` : `
      <div style="font-size:40px;margin-bottom:8px;">⚠️</div>
      <h1 style="margin:0 0 10px;font-size:18px;color:#c62828;">認証できませんでした</h1>
      <p style="font-size:14px;line-height:1.6;">${safeErr}</p>
      <a href="/index.html" class="btn">トップページへ戻る</a>
    `}
  </div>
</body>
</html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    // ★メール認証本登録会員のログイン照合中継（POST /api/login）
    if (request.method === "POST" && url.pathname === "/api/login") {
      return stub.fetch(request);
    }
    // ★パスワード再設定メール送信（POST /api/forgot-password）
    if (request.method === "POST" && url.pathname === "/api/forgot-password") {
      const body = await request.json().catch(() => ({}));
      const cleanEmail = String(body.email || "").trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return new Response(JSON.stringify({ ok: false, error: "正しいメールアドレスを入力してください。" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const tokenRes = await stub.fetch(new Request("https" + "://dummy/api/forgot-password-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      }));
      const tokenData = await tokenRes.json().catch(() => ({ ok: false }));

      if (tokenData && tokenData.ok && !tokenData.notFound && tokenData.resetUrl && env && env.RESEND_API_KEY) {
        await fetch("https" + "://api." + "resend.com" + "/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "HookupStickers <noreply@hookupstickers.com>",
            to: [cleanEmail],
            subject: "【HookupStickers】パスワード再設定のご案内（有効期限：10分）",
            text: `${tokenData.username || "会員"} 様\n\nHookupStickers のパスワード再設定リクエストを受け付けました。\n以下のリンクをクリックして、新しいパスワードを設定してください。\n\n▼ パスワード再設定ページ（発行から10分間のみ有効）\n${tokenData.resetUrl}\n\n※10分を過ぎるとリンクは無効になりますので、その場合はログイン画面より再度お手続きください。\n※このメールに心当たりがない場合は破棄してください（パスワードは変更されません）。\n\nHookupStickers 運営`,
          }),
        }).catch(() => {});
      }

      return new Response(JSON.stringify({
        ok: true,
        message: "ご入力いただいたメールアドレスが登録されている場合、パスワード再設定用のリンク（10分間有効）を送信しました。"
      }), { headers: { "Content-Type": "application/json" } });
    }

    // ★パスワード再設定ページ表示＆送信中継（/reset-password および POST /api/reset-password）
    if (request.method === "POST" && url.pathname === "/api/reset-password") {
      return stub.fetch(request);
    }

    if (url.pathname === "/reset-password") {
      const token = String(url.searchParams.get("token") || "").replace(/[^a-zA-Z0-9]/g, "");
      const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>パスワードの再設定 | HookupStickers</title>
  <style>
    body { font-family: sans-serif; background: #fff8f0; color: #3e2723; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 16px; box-sizing: border-box; }
    .box { background: #fff; border: 2px solid #ffcc80; border-radius: 16px; padding: 28px 22px; max-width: 420px; width: 100%; box-shadow: 0 4px 16px rgba(0,0,0,0.08); }
    h1 { margin: 0 0 10px; font-size: 20px; color: #e65100; text-align: center; }
    p { font-size: 13px; line-height: 1.6; color: #5d4037; margin-bottom: 16px; }
    label { display: block; font-size: 13px; font-weight: bold; margin-bottom: 6px; }
    input { width: 100%; padding: 11px; border: 1.5px solid #d7ccc8; border-radius: 8px; font-size: 15px; box-sizing: border-box; margin-bottom: 14px; }
    button { width: 100%; padding: 12px; background: #e65100; color: #fff; border: none; border-radius: 999px; font-size: 15px; font-weight: bold; cursor: pointer; }
    button:disabled { background: #bcaaa4; }
    .msg { display: none; margin-top: 14px; padding: 12px; border-radius: 8px; font-size: 13px; font-weight: bold; line-height: 1.5; text-align: center; }
    .back-link { display: block; text-align: center; margin-top: 16px; font-size: 13px; color: #e65100; font-weight: bold; text-decoration: none; }
  </style>
</head>
<body>
  <div class="box">
    <h1>🔑 パスワードの再設定</h1>
    <p>新しいパスワード（6文字以上）を入力して「パスワードを変更する」を押してください。</p>
    <div id="form-area">
      <label>新しいパスワード（6文字以上）</label>
      <input type="password" id="new-pass" placeholder="6文字以上の半角英数字など">
      <label>新しいパスワード（確認用）</label>
      <input type="password" id="new-pass-confirm" placeholder="もう一度入力してください">
      <button type="button" id="reset-btn" onclick="submitReset()">パスワードを変更する</button>
    </div>
    <div id="status-msg" class="msg"></div>
    <a href="/login.html" class="back-link">← ログイン画面へ戻る</a>
  </div>
  <script>
    async function submitReset() {
      var p1 = document.getElementById('new-pass').value;
      var p2 = document.getElementById('new-pass-confirm').value;
      var btn = document.getElementById('reset-btn');
      var msg = document.getElementById('status-msg');
      function show(text, ok) {
        msg.style.display = 'block';
        msg.style.background = ok ? '#e8f5e9' : '#ffebee';
        msg.style.color = ok ? '#2e7d32' : '#c62828';
        msg.style.border = ok ? '1px solid #a5d6a7' : '1px solid #ef9a9a';
        msg.textContent = text;
      }
      if (p1.length < 6) return show('新しいパスワードは6文字以上で入力してください。', false);
      if (p1 !== p2) return show('確認用パスワードが一致していません。', false);
      btn.disabled = true;
      btn.textContent = '変更中...';
      try {
        var res = await fetch('/api/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: ${JSON.stringify(token)}, newPassword: p1 })
        });
        var data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '変更に失敗しました');
        document.getElementById('form-area').style.display = 'none';
        show('✅ パスワードの再設定が完了しました！下のリンクより新しいパスワードでログインしてください。', true);
      } catch (e) {
        show('⚠️ ' + (e.message || 'エラーが発生しました'), false);
        btn.disabled = false;
        btn.textContent = 'パスワードを変更する';
      }
    }
  </script>
</body>
</html>`;
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    // ★ユーザー名リアルタイム重複・記号チェック（GET /api/check-username）
    if (request.method === "GET" && url.pathname === "/api/check-username") {
      const checkName = String(url.searchParams.get("name") || "").trim().toLowerCase();
      if (!checkName || checkName.length < 2 || checkName.length > 20 || !/^[a-zA-Z0-9ぁ-んァ-ヶ一-龠々ー]+$/.test(checkName)) {
        return new Response(JSON.stringify({ available: false }), { headers: { "Content-Type": "application/json" } });
      }
      const uRes = await stub.fetch(new Request("https" + "://dummy/api/users?key=" + encodeURIComponent(ADMIN_KEY)));
      const uList = await uRes.json().catch(() => []);
      const exists = Array.isArray(uList) && uList.some((u) => String(u.username || "").toLowerCase() === checkName);
      return new Response(JSON.stringify({ available: !exists }), { headers: { "Content-Type": "application/json" } });
    }


       // ★会員登録・ログイン中継API（3重AIボット・攻撃防御付き）
    if (request.method === "POST" && url.pathname === "/api/auth") {
      try {
        const body = await request.json();
        const { mode, email, password, username, role, trap, cfToken } = body;

        // 防御1：ハニーポット（隠し罠に文字が入っていたらAIボットとして即遮断）
        if (trap && String(trap).trim() !== "") {
          return new Response(JSON.stringify({ ok: false, error: "不正なアクセスを検知しました。" }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
          });
        }

        // 防御2：Cloudflare Turnstile（人間認証の検証）
        const turnstileSecret = "0x4AAAAAAGMV94hg0Hke00tUwk62-bxjvEQ";
        if (cfToken) {
          var tsHost = "challenges." + "cloudflare.com";
          const tsRes = await fetch("https://" + tsHost + "/turnstile/v0/siteverify", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: "secret=" + encodeURIComponent(turnstileSecret) + "&response=" + encodeURIComponent(cfToken),
          });
          const tsData = await tsRes.json();
          if (!tsData.success) {
            return new Response(JSON.stringify({ ok: false, error: "人間認証に失敗しました。ページを再読み込みしてお試しください。" }), {
              status: 403,
              headers: { "Content-Type": "application/json" },
            });
          }
        }

        // 防御3：レート制限（同じIPからの連続攻撃を1分間に5回までに制限）

        // ★新規登録時のユーザー名重複チェック
        if (mode === "register") {
          const cleanName = String(username || "").trim();
          if (!cleanName) {
            return new Response(JSON.stringify({ ok: false, error: "ユーザー名を入力してください。" }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }
          const existingUsers = await (await stub.fetch(new Request(`https://dummy/api/users?key=${ADMIN_KEY}`))).json();
          const isDuplicate = existingUsers.some(
            (u) => u.username && u.username.toLowerCase() === cleanName.toLowerCase()
          );
          if (isDuplicate) {
            return new Response(JSON.stringify({ ok: false, error: "そのユーザー名はすでに使用されています。別の名前を入力してください。" }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }
        }

        
        const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
        const rateRes = await stub.fetch(
          new Request("https://dummy/api/rate-limit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ip: clientIp }),
          })
        );
        if (!rateRes.ok) {
          return new Response(JSON.stringify({ ok: false, error: "短時間に試行回数が多すぎます。1分ほど待ってから再度お試しください。" }), {
            status: 429,
            headers: { "Content-Type": "application/json" },
          });
        }

        var authHost = "identitytoolkit." + "googleapis.com";
        var fsHost = "firestore." + "googleapis.com";

        var endpoint = mode === "register"
          ? "https://" + authHost + "/v1/accounts:signUp?key=" + FIREBASE_API_KEY
          : "https://" + authHost + "/v1/accounts:signInWithPassword?key=" + FIREBASE_API_KEY;

        const fbRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email, password: password, returnSecureToken: true }),
        });
        const fbData = await fbRes.json();

        if (!fbRes.ok) {
          return new Response(JSON.stringify({ ok: false, error: (fbData.error && fbData.error.message) || "AUTH_ERROR" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const uid = fbData.localId;
        const idToken = fbData.idToken;
        let finalUsername = username || email;
        let finalRole = role || "";

        if (mode === "register") {
          var fsUrl = "https://" + fsHost + "/v1/projects/" + FIREBASE_PROJECT_ID + "/databases/(default)/documents/users?documentId=" + uid;
          await fetch(fsUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
            body: JSON.stringify({
              fields: {
                username: { stringValue: finalUsername },
                role: { stringValue: finalRole },
                email: { stringValue: email },
                phoneVerified: { booleanValue: false },
              },
            }),
          });
          await stub.fetch(
            new Request("https://dummy/api/save-user", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ uid: uid, username: finalUsername, role: finalRole, email: email }),
            })
          );
        } else {
          var docUrl = "https://" + fsHost + "/v1/projects/" + FIREBASE_PROJECT_ID + "/databases/(default)/documents/users/" + uid;
          const docRes = await fetch(docUrl, {
            headers: { "Authorization": "Bearer " + idToken }
          });
          if (docRes.ok) {
            const docData = await docRes.json();
            if (docData.fields) {
              finalUsername = (docData.fields.username && docData.fields.username.stringValue) || email;
              finalRole = (docData.fields.role && docData.fields.role.stringValue) || "";
            }
          }
        }

        return new Response(
          JSON.stringify({ ok: true, user: { uid, email, username: finalUsername, role: finalRole } }),
          { headers: { "Content-Type": "application/json" } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    // ★ログイン本人による利用区分の変更API（POST /api/update-role）
       // ★ログイン本人による利用区分の変更API（自動トークン更新対応・再ログイン不要）
    if (request.method === "POST" && url.pathname === "/api/update-role") {
      try {
        const body = await request.json();
        const { uid, email, username, role, idToken, refreshToken } = body;

        if (!uid || !["client", "creator", "both"].includes(role)) {
          return new Response(JSON.stringify({ ok: false, error: "不正なリクエストです" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        let activeToken = idToken;

        // refreshTokenがあれば最新のidTokenを裏側で自動取得（期限切れ防止）
        if (refreshToken) {
          var tokenHost = "securetoken." + "googleapis.com";
          const refRes = await fetch("https://" + tokenHost + "/v1/token?key=" + FIREBASE_API_KEY, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(refreshToken),
          });
          if (refRes.ok) {
            const refData = await refRes.json();
            activeToken = refData.id_token || activeToken;
          }
        }

        // Firebase（Firestore）のデータを更新
        if (activeToken) {
          var fsHost = "firestore." + "googleapis.com";
          var fsUrl = "https://" + fsHost + "/v1/projects/" + FIREBASE_PROJECT_ID + "/databases/(default)/documents/users/" + uid + "?updateMask.fieldPaths=role";
          await fetch(fsUrl, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + activeToken },
            body: JSON.stringify({
              fields: {
                role: { stringValue: role }
              }
            }),
          });
        }

        // 運営管理画面（/admin）側の会員リストも最新区分に即時更新
        await stub.fetch(
          new Request("https://dummy/api/save-user", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uid: uid, username: username, role: role, email: email }),
          })
        );

        return new Response(JSON.stringify({ ok: true, idToken: activeToken }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    // ★イラスト違反通報＋控えメール自動送信API（/api/report-illust）
    if (url.pathname === "/api/report-illust" && request.method === "POST") {
      try {
        const body = await request.json();
        const saveRes = await stub.fetch(new Request("https://dummy/api/illusts/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }));
        const saveData = await saveRes.json().catch(() => ({ ok: true }));

        const toEmail = String(body.reporterEmail || "").trim();
        const apiKey = (typeof env !== "undefined" && env && env.RESEND_API_KEY) ? String(env.RESEND_API_KEY).trim() : "";
        let mailStatus = "skipped";

        if (toEmail && apiKey) {
          const mailText =
            (body.reporterUsername || "会員") + " 様\n\n" +
            "HookupStickers への違反通報を受け付けました。ご協力ありがとうございます。\n" +
            "以下の内容で運営チームへ報告いたしました。\n\n" +
            "----------------------------------------\n" +
            "■ 対象作品：" + (body.illustTitle || "") + "（ID: " + (body.illustId || "") + "）\n" +
            "■ 通報カテゴリー：" + (body.category || "") + "\n" +
            "■ 通報内容：\n" + (body.detail || "") + "\n" +
            "----------------------------------------\n\n" +
            "※本メールは送信専用です。";

          const endpoint = ["https", "://", "api.", "resend.com", "/emails"].join("");
          const mailRes = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Authorization": "Bearer " + apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "HookupStickers 運営事務局 <noreply@hookupstickers.com>",
              to: [toEmail],
              subject: "【HookupStickers】違反通報の受付控え",
              text: mailText,
            }),
          });
          mailStatus = mailRes.ok ? "sent" : ("err_" + mailRes.status);
        } else if (!apiKey) {
          mailStatus = "no_key";
        }

        return new Response(JSON.stringify({ ok: true, saveData: saveData, mailStatus: mailStatus }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }




    // WebSocketまたはデータAPIへのアクセス
    if (
      url.pathname === "/ws" ||
      url.pathname === "/api/contact" ||
      url.pathname === "/api/inquiries" ||
      url.pathname === "/api/save-user" ||
      url.pathname === "/api/users" ||
      url.pathname === "/api/delete-user" ||
      url.pathname === "/api/video-tap" ||
      url.pathname === "/api/short-ads" ||
      (request.method === "GET" && url.pathname === "/api/plan-requests") ||
      url.pathname === "/api/stamp-url-logs" ||
      url.pathname.startsWith("/api/illusts")
    ) {
      return stub.fetch(request);
    }






    // ★新設：年別・月別 売上管理ページ（/admin-sales）
    // ★新設：年別・月別 売上管理ページ（/admin-sales）
    if (url.pathname === "/admin-sales") {
      if (url.searchParams.get("key") !== ADMIN_KEY) {
        return new Response("アクセス権限がありません（パスワードが違います）", {
          status: 401,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
      let safeSales = [];
      try {
        const res = await stub.fetch(new Request(`https://dummy/api/sales-ledger?key=${ADMIN_KEY}`));
        const data = await res.json();
        if (Array.isArray(data)) safeSales = data;
      } catch (e) {}

      const salesHtml = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>年別・月別 売上管理台帳 | HookupStickers</title>
  <style>
    body { font-family: sans-serif; background: #fff8f0; color: #3e2723; margin: 0; padding: 16px; }
    .wrap { max-width: 820px; margin: 0 auto; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .back-btn { background: #5d4037; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: bold; }
    .year-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    .year-btn { border: 2px solid #2e7d32; background: #fff; color: #2e7d32; font-weight: bold; padding: 8px 16px; border-radius: 999px; cursor: pointer; font-size: 14px; }
    .year-btn.active { background: #2e7d32; color: #fff; }
    .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-bottom: 20px; }
    .card { background: #fff; border: 2px solid #c8e6c9; border-radius: 12px; padding: 14px; }
    .card-label { font-size: 12px; color: #555; margin-bottom: 4px; }
    .card-val { font-size: 22px; font-weight: bold; color: #1b5e20; }
    table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 10px; overflow: hidden; margin-bottom: 24px; font-size: 13px; }
    th, td { border: 1px solid #e0e0e0; padding: 10px 8px; text-align: right; }
    th { background: #e8f5e9; color: #1b5e20; text-align: center; }
    td:first-child, th:first-child { text-align: center; }
    .csv-btn { background: #1565c0; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 13px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top-bar">
      <h1 style="margin:0;font-size:20px;color:#1b5e20;">📊 年別・月別 売上管理台帳（1年刻み集計）</h1>
      <a href="/admin?key=${ADMIN_KEY}" class="back-btn">← 管理者トップへ戻る</a>
    </div>

    <div class="year-tabs" id="yearTabs"></div>
    <div class="summary-grid" id="yearSummary"></div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <h2 style="margin:0;font-size:16px;color:#2e7d32;" id="monthTableTitle">📅 月別売上内訳（1月〜12月）</h2>
      <button type="button" class="csv-btn" onclick="downloadYearCsv()">⬇️ この年のCSVをダウンロード</button>
    </div>
    <table>
      <thead>
        <tr>
          <th>月</th>
          <th>決済件数</th>
          <th>総売上（税込）</th>
          <th>Stripe手数料目安(3.6%)</th>
          <th>手取り見込額</th>
        </tr>
      </thead>
      <tbody id="monthTableBody"></tbody>
    </table>

    <h2 style="margin:0 0 8px;font-size:16px;color:#3e2723;" id="detailTableTitle">🧾 決済完了明細一覧</h2>
    <table>
      <thead>
        <tr>
          <th>決済日時</th>
          <th>会員名 / ID</th>
          <th>プラン</th>
          <th>売上金額</th>
          <th>手取り目安</th>
        </tr>
      </thead>
      <tbody id="detailTableBody"></tbody>
    </table>
  </div>

  <script>
    const ALL_SALES = ${JSON.stringify(safeSales).replace(/</g, "\\u003c")};
    const currentYear = new Date().getFullYear();
    const yearSet = new Set([currentYear]);
    ALL_SALES.forEach(s => { if (s && s.year) yearSet.add(Number(s.year)); });
    const years = Array.from(yearSet).sort((a, b) => b - a);
    let selectedYear = years.at(0) || currentYear;

    function renderSalesPage(yr) {
      selectedYear = yr;
      const tabsEl = document.getElementById("yearTabs");
      tabsEl.innerHTML = years.map(y =>
        '<button type="button" class="year-btn ' + (y === yr ? 'active' : '') + '" onclick="renderSalesPage(' + y + ')">' + y + '年（1月〜12月）</button>'
      ).join("");

      const yrSales = ALL_SALES.filter(s => s && Number(s.year) === yr);
      const totalAmt = yrSales.reduce((a, b) => a + Number(b.amount || 0), 0);
      const totalFee = yrSales.reduce((a, b) => a + Number(b.stripeFee || 0), 0);
      const totalNet = yrSales.reduce((a, b) => a + Number(b.netAmount || 0), 0);

      document.getElementById("yearSummary").innerHTML =
        '<div class="card"><div class="card-label">' + yr + '年 決済件数</div><div class="card-val">' + yrSales.length.toLocaleString() + ' 件</div></div>' +
        '<div class="card"><div class="card-label">' + yr + '年 総売上（税込）</div><div class="card-val">' + totalAmt.toLocaleString() + ' 円</div></div>' +
        '<div class="card"><div class="card-label">Stripe手数料目安（3.6%）</div><div class="card-val" style="color:#c62828;">-' + totalFee.toLocaleString() + ' 円</div></div>' +
        '<div class="card"><div class="card-label">' + yr + '年 手取り見込額</div><div class="card-val">' + totalNet.toLocaleString() + ' 円</div></div>';

      document.getElementById("monthTableTitle").textContent = "📅 " + yr + "年 月別売上内訳（1月〜12月）";
      let mRows = "";
      for (let m = 1; m <= 12; m++) {
        const mSales = yrSales.filter(s => Number(s.month) === m);
        const mAmt = mSales.reduce((a, b) => a + Number(b.amount || 0), 0);
        const mFee = mSales.reduce((a, b) => a + Number(b.stripeFee || 0), 0);
        const mNet = mSales.reduce((a, b) => a + Number(b.netAmount || 0), 0);
        mRows += '<tr style="' + (mSales.length > 0 ? 'background:#f1f8e9;font-weight:bold;' : 'color:#888;') + '">' +
          '<td>' + m + '月</td>' +
          '<td>' + mSales.length + ' 件</td>' +
          '<td>' + mAmt.toLocaleString() + ' 円</td>' +
          '<td>' + mFee.toLocaleString() + ' 円</td>' +
          '<td>' + mNet.toLocaleString() + ' 円</td>' +
        '</tr>';
      }
      document.getElementById("monthTableBody").innerHTML = mRows;

      document.getElementById("detailTableTitle").textContent = "🧾 " + yr + "年 決済完了明細一覧（" + yrSales.length + "件）";
      document.getElementById("detailTableBody").innerHTML = yrSales.length === 0
        ? '<tr><td colspan="5" style="text-align:center;color:#777;padding:16px;">' + yr + '年の本番決済売上データはまだありません。</td></tr>'
        : yrSales.map(s =>
            '<tr>' +
              '<td style="text-align:left;">' + (s.date || "") + '</td>' +
              '<td style="text-align:left;"><strong>' + String(s.username || "").replace(/</g, "&lt;") + '</strong><br><span style="font-size:11px;color:#666;">申請ID: ' + s.adId + '</span></td>' +
              '<td>' + Number(s.limit || 0).toLocaleString() + '回枠</td>' +
              '<td><strong>' + Number(s.amount || 0).toLocaleString() + ' 円</strong></td>' +
              '<td>' + Number(s.netAmount || 0).toLocaleString() + ' 円</td>' +
            '</tr>'
          ).join("");
    }

    function downloadYearCsv() {
      const yrSales = ALL_SALES.filter(s => s && Number(s.year) === selectedYear);
      const lines = ["決済日時,年,月,申請ID,会員名,UID,クリック枠,総売上(円),Stripe手数料目安(円),手取り見込額(円)"];
      yrSales.forEach(s => {
        lines.push([s.date, s.year, s.month, s.adId, '"' + String(s.username || "").replace(/"/g, '""') + '"', s.uid, s.limit, s.amount, s.stripeFee, s.netAmount].join(","));
      });
      const blob = new Blob(["\\uFEFF" + lines.join("\\n")], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "hookupstickers_sales_" + selectedYear + ".csv";
      a.click();
    }

    renderSalesPage(selectedYear);
  </script>
</body>
</html>`;
      return new Response(salesHtml, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    


    // ★秘密の管理者ページ（お問い合わせ＋会員一覧も見られます）
    if (url.pathname === "/admin") {
      if (url.searchParams.get("key") !== ADMIN_KEY) {
        return new Response("アクセス権限がありません（パスワードが違います）", {
          status: 401,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
      const list = await (await stub.fetch(new Request(`https://dummy/api/inquiries?key=${ADMIN_KEY}`))).json();
      const users = await (await stub.fetch(new Request(`https://dummy/api/users?key=${ADMIN_KEY}`))).json();

      const videoTapData = await (await stub.fetch(new Request(`https://dummy/api/video-tap?key=${ADMIN_KEY}`))).json();
            const shortAdsList = await (await stub.fetch(new Request(`https://dummy/api/short-ads?key=${ADMIN_KEY}`))).json();
        const pendingAds = shortAdsList.filter(a => (a.status || "pending") === "pending").reverse();
     

      const activeAndQueued = shortAdsList.filter(a => a.status === "approved" || a.status === "queued" || a.status === "payment_pending");
      const finishedAds = shortAdsList.filter(a => a.status === "completed" || a.status === "rejected").slice(0, 10);
      const displayAds = [...pendingAds, ...activeAndQueued, ...finishedAds];

      const shortAdsHtml = displayAds.length === 0
        ? "<p style='font-size:13px;color:#666;'>表示するショート動画申請はありません。</p>"
        : displayAds.map(ad => {
            const st = ad.status || "pending";
            const feeYen = Math.round(Number(ad.limit || 1000) * 0.1);
            const clicks = Number(ad.clicks || 0);
            const limit = Number(ad.limit || 1000);
            let remainText = "";
            if (st === "approved" && ad.startedAt) {
              const leftMs = Math.max(0, (7 * 24 * 60 * 60 * 1000) - (Date.now() - Number(ad.startedAt)));
              const leftHours = Math.ceil(leftMs / (1000 * 60 * 60));
              remainText = ` ｜ 残り約${leftHours}時間`;
            }

            const statusLabel = st === "approved"
              ? "<span style='color:#2e7d32;font-weight:bold;'>🟢 トップ掲載中</span>"
              : st === "queued"
              ? "<span style='color:#6a1b9a;font-weight:bold;'>📅 掲載予約待ち（決済済み）</span>"
              : st === "payment_pending"
              ? "<span style='color:#1565c0;font-weight:bold;'>💳 決済処理中（お支払い待ち）</span>"
              : st === "completed"
              ? `<span style='color:#546e7a;font-weight:bold;'>🏁 掲載終了（${ad.endedReason || "完了"}）</span>`
              : st === "rejected"
              ? "<span style='color:#c62828;font-weight:bold;'>❌ 不許可</span>"
              : "<span style='color:#e65100;font-weight:bold;'>⏳ 未決定（古い順優先）</span>";

            return `
              <div class="ad-req-card" data-status="${st}" data-search="${(ad.title + " " + ad.username + " " + ad.uid + " " + ad.id).toLowerCase().replace(/"/g, "&quot;")}" style="background:#fff;border:2px solid ${st === "approved" ? "#2e7d32" : st === "queued" ? "#8e24aa" : st === "pending" ? "#e65100" : "#ffcc80"};border-radius:12px;padding:14px;margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:4px;">
                  <span style="font-size:11px;color:#777;">申請ID：<strong>${ad.id}</strong> ｜ ${ad.date}</span>
                  <span>${statusLabel}</span>
                </div>
                <div style="font-weight:bold;font-size:15px;margin-bottom:4px;">🎬 ${ad.title.replace(/</g, "&lt;")}</div>
                <div style="font-size:12px;background:#fff8f0;border:1px solid #ffe0b2;padding:6px 10px;border-radius:6px;margin-bottom:6px;">
                  👤 <strong>申請会員：</strong><a href="/my_page_${encodeURIComponent(ad.username)}" target="_blank" style="color:#e65100;font-weight:bold;">${ad.username.replace(/</g, "&lt;")}</a>（UID: <code>${String(ad.uid || "").replace(/</g, "&lt;")}</code>）<br>
                  📊 <strong>クリック消化：</strong><strong>${clicks.toLocaleString()} / ${limit.toLocaleString()} 回</strong>（${feeYen.toLocaleString()}円分）${remainText} ｜ ${ad.mp4Info || ""}
                </div>
                <div style="font-size:12px;margin-bottom:6px;word-break:break-all;">リンク先：<a href="${ad.url.replace(/"/g, "&quot;")}" target="_blank" style="color:#e65100;">${ad.url.replace(/</g, "&lt;")}</a></div>
                ${ad.stripeUrl ? `<div style="font-size:11px;color:#1565c0;background:#e3f2fd;padding:5px 8px;border-radius:6px;margin-bottom:6px;word-break:break-all;">Stripe URL：${ad.stripeUrl.replace(/</g, "&lt;")}</div>` : ""}
                ${st === "rejected" && ad.rejectReason ? `<div style="background:#ffebee;color:#c62828;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:8px;">拒否理由：${ad.rejectReason.replace(/</g, "&lt;")}</div>` : ""}
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                  <button type="button" onclick="reviewShortAd('${ad.id}', 'payment_pending', ${feeYen})" style="flex:1;min-width:120px;background:#1565c0;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">✅ 承諾（決済待ちへ）</button>
                  <button type="button" onclick="reviewShortAd('${ad.id}', 'paid', ${feeYen})" style="flex:1;min-width:120px;background:#2e7d32;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">💰 入金確認・掲載予約</button>
                  <button type="button" onclick="reviewShortAd('${ad.id}', 'test_paid', ${feeYen})" style="flex:1;min-width:130px;background:#6a1b9a;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">🧪 テスト決済完了（挙動確認）</button>
                  <button type="button" onclick="setTestClicks('${ad.id}', ${clicks}, ${limit})" style="background:#00838f;color:#fff;border:none;padding:8px 10px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">🔢 テストクリック指定</button>

                  <button type="button" onclick="reviewShortAd('${ad.id}', 'rejected', ${feeYen})" style="background:#c62828;color:#fff;border:none;padding:8px 10px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">❌ 不許可</button>
                  <button type="button" onclick="deleteShortAd('${ad.id}')" style="background:#424242;color:#fff;border:none;padding:8px 10px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:11px;">🗑️ 削除</button>

                </div>
              </div>
            `;
          }).join("");

      const latestNoticeHtml = `
        <div style="margin-bottom:14px;text-align:right;">
          <a href="/admin-sales?key=${ADMIN_KEY}" style="display:inline-block;background:#2e7d32;color:#fff;text-decoration:none;font-weight:bold;padding:10px 16px;border-radius:8px;font-size:13px;">📊 年別・月別 売上管理台帳を開く ↗</a>
        </div>
        <div style="background:#fff3e0;border:2px solid #e65100;border-radius:12px;padding:16px;margin-bottom:24px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
            <h2 style="margin:0;color:#e65100;font-size:17px;">🔔 動画申請・掲載キュー（未決定:${pendingAds.length}件）</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <select id="tagFilterSelect" onchange="filterAdCards()" style="padding:6px 8px;border-radius:6px;border:1px solid #ffcc80;font-size:12px;">
                <option value="all">すべて表示</option>
                <option value="pending">⏳ 未決定のみ</option>
                <option value="payment_pending">💳 決済処理中</option>
                <option value="queued">📅 掲載予約待ち</option>
                <option value="approved">🟢 トップ掲載中</option>
                <option value="completed">🏁 掲載終了</option>
                <option value="rejected">❌ 不許可</option>
              </select>
              <input type="text" id="tagSearchInput" oninput="filterAdCards()" placeholder="タイトル・会員名・UID検索" style="padding:6px 8px;border-radius:6px;border:1px solid #ffcc80;font-size:12px;width:150px;">
            </div>
          </div>
          ${shortAdsHtml}
        </div>
        <script>
          function filterAdCards() {
            const tag = document.getElementById("tagFilterSelect").value;
            const kw = document.getElementById("tagSearchInput").value.toLowerCase().trim();
            document.querySelectorAll(".ad-req-card").forEach(card => {
              const matchTag = (tag === "all" || card.dataset.status === tag);
              const matchKw = (!kw || card.dataset.search.includes(kw));
              card.style.display = (matchTag && matchKw) ? "block" : "none";
            });
          }
          async function reviewShortAd(id, status, feeYen) {
            let reason = "";
            let stripeUrl = undefined;
            let sendStatus = status;
            if (status === "rejected") {
              reason = prompt("不許可（拒否）の理由を入力してください（会員画面に表示されます）：", "規約または動画基準を満たしていないため");
              if (reason === null) return;                                   } else if (status === "payment_pending") {
              if (!confirm("この申請（上限 " + feeYen + "円分）を承諾し、該当プランのStripe決済リンクを自動セットしますか？")) return;



            } else if (status === "paid") {
              if (!confirm("Stripeでの入金（" + feeYen + "円）を確認済みですか？\\n空き枠があれば即座に掲載開始、掲載中があれば予約待ちキューに入ります。")) return;
            } else if (status === "test_paid") {
              if (!confirm("【決済完了・自動承認テスト】会員がStripe決済を完了した直後の挙動をシミュレートし、自動でトップ掲載（または予約キュー）へ反映しますか？")) return;
              sendStatus = "paid";
              isTest = true;
            }

            const res = await fetch("/api/short-ads", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "set_status", key: "${ADMIN_KEY}", id: id, status: sendStatus, reason: reason, stripeUrl: stripeUrl })
            });
            if (res.ok) location.reload();
          }
          async function deleteShortAd(id) {
            if (!confirm("この申請ログと動画データをサーバーから完全に抹消しますか？（元に戻せません）")) return;
            const res = await fetch("/api/short-ads", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "delete", key: "${ADMIN_KEY}", id: id })
            });
            if (res.ok) location.reload();
          }
                    async function setTestClicks(id, curClicks, limit) {
            const val = prompt("【テスト用】新しいクリック数を半角数字で入力してください（上限：" + limit + "回）\\n※上限以上を入力すると即座に掲載終了し、次の動画またはshort1.mp4へ自動切替されます。", String(curClicks));
            if (val === null || val.trim() === "" || isNaN(Number(val))) return;
            const res = await fetch("/api/short-ads", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "set_test_clicks", key: "${ADMIN_KEY}", id: id, clicks: Number(val) })
            });
            if (res.ok) location.reload();
          }

        </script>
      `;



      
      const roleMap = { client: "依頼者", creator: "クリエイター", both: "両方" };
      const usersHtml =
        users.length === 0
          ? "<p>まだ登録会員はいません。</p>"
          : users
              .map(
                (u) => `
            <div style="background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-size:12px;color:#888;">登録日時：${u.date}</div>
                <div style="font-weight:bold;font-size:15px;">👤 ${u.username.replace(/</g, "&lt;")}（${roleMap[u.role] || "未設定"}）</div>
                <div style="font-size:13px;color:#555;">${u.email.replace(/</g, "&lt;")}</div>
              </div>
              <button type="button" onclick="deleteUser('${u.uid}', '${u.username.replace(/'/g, "\\'")}')" style="background:#d93025;color:#fff;border:none;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:bold;cursor:pointer;white-space:nowrap;">🗑️ 削除</button>
            </div>`
              )
              .join("");


      const itemsHtml =
        list.length === 0
          ? "<p>まだお問い合わせはありません。</p>"
          : list
              .map(
                (item) => `
            <div style="background:#fff;border:1px solid #ddd;border-radius:10px;padding:16px;margin-bottom:12px;">
              <div style="font-size:12px;color:#888;">${item.date}</div>
              <div style="font-weight:bold;font-size:16px;margin:4px 0;">${item.subject.replace(/</g, "&lt;")}</div>
              <div style="font-size:13px;color:#06c755;margin-bottom:8px;">宛名：${item.name.replace(/</g, "&lt;")}</div>
              <div style="white-space:pre-wrap;font-size:14px;background:#f9f9f9;padding:10px;border-radius:6px;">${item.message.replace(/</g, "&lt;")}</div>
            </div>`
              )
              .join("");

      const videoBoxHtml = `
        <div style="background:#fff0f0;border:2px solid #ffcccc;border-radius:12px;padding:16px;margin-bottom:24px;">
          <h3 style="margin:0 0 8px;color:#d93025;">▶ 最新ショート動画のタップ回数</h3>
          <div style="font-size:28px;font-weight:bold;color:#0f0f0f;margin-bottom:4px;"><span id="video-tap-count">${videoTapData.count || 0}</span> タップ</div>
          <div style="font-size:12px;color:#666;margin-bottom:12px;">最終リセット日時：<span id="video-tap-reset">${videoTapData.resetAt || "初期状態"}</span></div>
          <button type="button" onclick="resetVideoTaps()" style="background:#d93025;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:bold;cursor:pointer;font-size:13px;">🔄 タップ回数を0にリセットする</button>
        </div>
             <script>
          async function resetVideoTaps() {
            if (!confirm("最新ショート動画のタップ回数を0にリセットしますか？")) return;
            const res = await fetch("/api/video-tap", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "reset", key: "${ADMIN_KEY}" })
            });
            if (res.ok) {
              const d = await res.json();
              document.getElementById("video-tap-count").textContent = d.count;
              document.getElementById("video-tap-reset").textContent = d.resetAt;
              alert("タップ回数を0にリセットしました！");
            }
          }

          async function deleteUser(uid, name) {
            if (!confirm("会員「" + name + "」を一覧から削除しますか？（同じ名前で再登録できるようになります）")) return;
            const res = await fetch("/api/delete-user", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ key: "${ADMIN_KEY}", uid: uid })
            });
            if (res.ok) {
              alert("削除しました！");
              location.reload();
            }
          }
        </script>
      `;

            const planList = await (await stub.fetch(new Request(`https://dummy/api/plan-requests?key=${ADMIN_KEY}`))).json();
      const plansHtml = planList.length === 0
        ? "<p style='font-size:13px;color:#666;'>まだ企画依頼の応募はありません。</p>"
        : planList.map(p => `
            <div style="background:#fff;border:1px solid #ffcc80;border-radius:10px;padding:14px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#888;margin-bottom:4px;">
                <span>${p.date}（応募者：${p.sender.replace(/</g, "&lt;")}）</span>
                <button type="button" onclick="deletePlanReq('${p.id}')" style="background:#757575;color:#fff;border:none;padding:4px 8px;border-radius:4px;font-size:11px;cursor:pointer;">削除</button>
              </div>
              <div style="font-weight:bold;font-size:15px;color:#e65100;margin-bottom:4px;">① シチュエーション：${p.theme.replace(/</g, "&lt;")}</div>
              <div style="font-size:13px;font-weight:bold;margin-bottom:6px;">② 希望クリエイター・スタンプ：${p.target.replace(/</g, "&lt;")}</div>
              <div style="white-space:pre-wrap;font-size:13px;background:#fff8f0;padding:10px;border-radius:6px;">③ 詳細：${p.detail.replace(/</g, "&lt;")}</div>
            </div>
          `).join("") + `<script>async function deletePlanReq(id){if(!confirm("この企画アイデアを削除しますか？"))return;const r=await fetch("/api/plan-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"delete",key:"${ADMIN_KEY}",id:id})});if(r.ok)location.reload();}</script>`;

      const allIllusts = await (await stub.fetch(new Request("https://dummy/api/illusts"))).json();
      const adminIllustsHtml = allIllusts.length === 0
        ? "<p style='font-size:13px;color:#666;'>まだ投稿されたイラストはありません。</p>"
        : allIllusts.map(il => `
            <div class="admin-illust-card" data-kw="${(il.title + " " + il.username + " " + (il.tags || []).join(" ") + " " + il.id).toLowerCase().replace(/"/g, "&quot;")}" style="background:#fff;border:1px solid #ffcc80;border-radius:10px;padding:10px;display:flex;align-items:center;gap:12px;margin-bottom:8px;">
              <img src="${il.mainImage}" style="width:64px;height:64px;object-fit:contain;border-radius:8px;border:1px solid #eee;background:#fffdf9;">
              <div style="flex:1;min-width:0;">
                <div style="font-size:11px;color:#888;">ID: ${il.id} ｜ 投稿：${il.date}</div>
                <div style="font-weight:bold;font-size:14px;color:#2b1d12;">${il.title.replace(/</g, "&lt;")}</div>
                <div style="font-size:12px;color:#555;">投稿者：${il.username.replace(/</g, "&lt;")}</div>
              </div>
              <button type="button" onclick="adminDeleteIllust('${il.id}', '${il.title.replace(/'/g, "\\'")}')" style="background:#c62828;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-size:12px;font-weight:bold;cursor:pointer;white-space:nowrap;">🗑️ 強制削除</button>
            </div>
          `).join("");

      const adminIllustBoxHtml = `
        <div style="background:#fff8f0;border:2px solid #ffcc80;border-radius:12px;padding:16px;margin-bottom:24px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
            <h2 style="margin:0;color:#e65100;font-size:17px;">🎨 投稿イラスト検索・削除管理（全${allIllusts.length}件）</h2>
            <input type="text" id="adminIllustSearch" oninput="filterAdminIllusts()" placeholder="作品名・会員名・タグ・IDで検索" style="padding:7px 10px;border-radius:8px;border:1px solid #ffcc80;font-size:12px;width:210px;">
          </div>
          <div style="max-height:360px;overflow-y:auto;">${adminIllustsHtml}</div>
        </div>
        <script>
          function filterAdminIllusts() {
            const kw = document.getElementById("adminIllustSearch").value.toLowerCase().trim();
            document.querySelectorAll(".admin-illust-card").forEach(c => {
              c.style.display = (!kw || c.dataset.kw.includes(kw)) ? "flex" : "none";
            });
          }
          async function adminDeleteIllust(id, title) {
            if (!confirm("イラスト「" + title + "」を完全に削除しますか？（この操作は取り消せません）")) return;
            const r = await fetch("/api/illusts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "admin_delete", key: "${ADMIN_KEY}", id: id })
            });
            if (r.ok) { alert("削除しました！"); location.reload(); }
          }
        </script>
      `;

      return new Response(
        `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>運営管理画面</title><link rel="icon" href="/icon.png?v=5" type="image/png"></head><body style="font-family:sans-serif;background:#f4f4f4;padding:20px;max-width:680px;margin:0 auto;"><div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
  <a href="/admin/stamp-urls?key=${ADMIN_KEY}" style="background:#06c755;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-size:13px;font-weight:bold;">🔗 LINEスタンプURL審査ページへ</a>
  <a href="/admin/reports?key=${ADMIN_KEY}" style="background:#d93025;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-size:13px;font-weight:bold;">🚨 通報センターへ</a>
</div>
${latestNoticeHtml}${videoBoxHtml}<h2>👥 登録会員一覧（${users.length}名）</h2>${usersHtml}<hr style="margin:30px 0;"><h2>💡 企画依頼アイデアBOX（${planList.length}件）</h2>${plansHtml}<hr style="margin:30px 0;">${adminIllustBoxHtml}<h2>📩 お問い合わせ受信BOX（最新100件）</h2>${itemsHtml}</body></html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

        // ★管理専用ページ1：LINEスタンプ公式URL 審査・履歴管理（/admin/stamp-urls）
    if (url.pathname === "/admin/stamp-urls") {
      if (url.searchParams.get("key") !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
      const logs = await (await stub.fetch(new Request(`https://dummy/api/stamp-url-logs?key=${ADMIN_KEY}`))).json();
      const pendingLogs = logs.filter((l) => l.status === "pending").reverse();
      const otherLogs = logs.filter((l) => l.status !== "pending");
      const ordered = [...pendingLogs, ...otherLogs];

      const rowsHtml = ordered.length === 0
        ? "<p>まだLINEスタンプURLの申請はありません。</p>"
        : ordered.map((l) => {
            const stBadge = l.status === "approved" ? "<span style='color:#2e7d32;font-weight:bold;'>✅ 承認済み</span>"
              : l.status === "rejected" ? "<span style='color:#c62828;font-weight:bold;'>❌ 不承認</span>"
              : l.status === "withdrawn" ? "<span style='color:#ef6c00;font-weight:bold;'>⚠️ 本人取り下げ済み</span>"
              : "<span style='color:#e65100;font-weight:bold;'>⏳ 未判定（古い順優先）</span>";
            return `
              <div class="url-log-card" data-kw="${(l.illustTitle + " " + l.username + " " + l.stampUrl + " " + l.status).toLowerCase().replace(/"/g, "&quot;")}" style="background:#fff;border:2px solid ${l.status === "pending" ? "#06c755" : "#ddd"};border-radius:12px;padding:14px;margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;color:#666;margin-bottom:6px;">
                  <span>申請日時：${l.date}</span>
                  <span>${stBadge}</span>
                </div>
                <div style="font-weight:bold;font-size:15px;margin-bottom:4px;">🎨 作品：${l.illustTitle.replace(/</g, "&lt;")}（投稿者：${l.username.replace(/</g, "&lt;")}）</div>
                <div style="font-size:12px;margin-bottom:4px;">🔗 紐づけイラストページ：<a href="/illust_detail.html?id=${encodeURIComponent(l.illustId)}" target="_blank">/illust_detail.html?id=${l.illustId}</a></div>
                <div style="font-size:12px;margin-bottom:8px;word-break:break-all;background:#f9f9f9;padding:8px;border-radius:6px;">申請LINE URL：<a href="${l.stampUrl.replace(/"/g, "&quot;")}" target="_blank" style="color:#06c755;font-weight:bold;">${l.stampUrl.replace(/</g, "&lt;")}</a><div style="color:#777;margin-top:4px;">状況メモ：${(l.note || "").replace(/</g, "&lt;")}</div></div>
                <div style="display:flex;gap:8px;">
                  <button type="button" onclick="reviewStampUrl('${l.illustId}','approved')" style="flex:1;background:#2e7d32;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;">✅ 承認</button>
                  <button type="button" onclick="reviewStampUrl('${l.illustId}','rejected')" style="flex:1;background:#c62828;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;">❌ 不承認</button>
                  <button type="button" onclick="deleteStampUrlLog('${l.illustId}')" style="background:#424242;color:#fff;border:none;padding:8px 12px;border-radius:6px;font-weight:bold;cursor:pointer;">🗑️ 削除</button>
                </div>
              </div>
            `;
          }).join("");

      return new Response(
        `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LINEスタンプURL審査ページ</title></head><body style="font-family:sans-serif;background:#f4f4f4;padding:20px;max-width:720px;margin:0 auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px;">
            <h1 style="margin:0;font-size:20px;">🔗 LINEスタンプ公式URL 審査管理（未判定:${pendingLogs.length}件）</h1>
            <a href="/admin?key=${ADMIN_KEY}" style="background:#333;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-size:13px;">← 管理トップへ</a>
          </div>
          <input type="text" id="urlSearchBox" oninput="filterUrlLogs()" placeholder="作品名・会員名・URL・ステータスで過去履歴検索" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;margin-bottom:16px;font-size:14px;">
          ${rowsHtml}
          <script>
            function filterUrlLogs(){const kw=document.getElementById("urlSearchBox").value.toLowerCase().trim();document.querySelectorAll(".url-log-card").forEach(c=>{c.style.display=(!kw||c.dataset.kw.includes(kw))?"block":"none";});}
            async function reviewStampUrl(id,decision){if(!confirm(decision==="approved"?"このLINEスタンプURLを承認して公開しますか？":"この申請を不承認にしますか？"))return;const r=await fetch("/api/illusts/stamp-url",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"review",key:"${ADMIN_KEY}",illustId:id,decision:decision})});if(r.ok)location.reload();}
            async function deleteStampUrlLog(id){if(!confirm("このURL申請ログを完全に削除しますか？"))return;const r=await fetch("/api/illusts/stamp-url",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"delete_log",key:"${ADMIN_KEY}",illustId:id})});if(r.ok)location.reload();}
          </script>
        </body></html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

     // ★管理専用ページ2：通報センター（/admin/reports）
    if (url.pathname === "/admin/reports") {
      try {
        if (url.searchParams.get("key") !== ADMIN_KEY) return new Response("Unauthorized", { status: 401 });
        const repRes = await stub.fetch(new Request(`https://dummy/api/illusts/report?key=${ADMIN_KEY}`));
        const reports = await repRes.json().catch(() => []);
        const safeReports = Array.isArray(reports) ? reports : [];

        const repHtml = safeReports.length === 0
          ? "<p>現在、違反通報はありません。</p>"
          : safeReports.map((r) => {
              const title = String(r.illustTitle || "無題");
              const cat = String(r.category || "未分類");
              const detail = String(r.detail || "");
              const tUid = String(r.targetUid || "不明");
              const tName = String(r.targetUsername || "不明");
              const rUid = String(r.reporterUid || "不明");
              const rName = String(r.reporterUsername || "ゲスト");
              const kw = (title + " " + cat + " " + detail + " " + rUid + " " + tUid + " " + tName).toLowerCase().replace(/"/g, "&quot;");
              return `
                <div class="rep-card" data-kw="${kw}" style="background:#fff;border:2px solid #ef9a9a;border-radius:12px;padding:14px;margin-bottom:12px;">
                  <div style="display:flex;justify-content:space-between;font-size:12px;color:#666;margin-bottom:6px;">
                    <span>通報日時：${String(r.date || "")}</span>
                    <span style="background:#ffebee;color:#c62828;padding:2px 8px;border-radius:6px;font-weight:bold;">${cat.replace(/</g, "&lt;")}</span>
                  </div>
                  <div style="font-weight:bold;font-size:15px;margin-bottom:4px;">🎨 対象作品：${title.replace(/</g, "&lt;")}</div>
                  <div style="font-size:12px;margin-bottom:6px;">🔗 対象ページ：<a href="/illust_detail.html?id=${encodeURIComponent(String(r.illustId || ""))}" target="_blank">/illust_detail.html?id=${String(r.illustId || "")}</a></div>
                  <div style="font-size:12px;background:#f5f5f5;padding:8px;border-radius:6px;margin-bottom:6px;">
                    <div><strong>通報された会員ID：</strong>${tUid.replace(/</g, "&lt;")}（${tName.replace(/</g, "&lt;")}）</div>
                    <div><strong>通報した会員ID：</strong>${rUid.replace(/</g, "&lt;")}（${rName.replace(/</g, "&lt;")}）</div>
                  </div>
                  <div style="white-space:pre-wrap;font-size:13px;background:#fff8f8;border:1px solid #ffcdd2;padding:10px;border-radius:6px;margin-bottom:10px;">${detail.replace(/</g, "&lt;")}</div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" onclick="purgeIllustPage('${String(r.illustId || "")}','${title.replace(/'/g, "\\'")}')" style="flex:1;background:#c62828;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:bold;cursor:pointer;">🔥 画像ページを完全削除する</button>
                    <button type="button" onclick="dismissReport('${String(r.id || "")}')" style="background:#616161;color:#fff;border:none;padding:8px 12px;border-radius:6px;font-weight:bold;cursor:pointer;">通報ログのみ消去</button>
                  </div>
                </div>
              `;
            }).join("");

        return new Response(
          `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>通報センター</title></head><body style="font-family:sans-serif;background:#f4f4f4;padding:20px;max-width:720px;margin:0 auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px;">
              <h1 style="margin:0;font-size:20px;color:#c62828;">🚨 通報センター（全${safeReports.length}件・新着順）</h1>
              <a href="/admin?key=${ADMIN_KEY}" style="background:#333;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-size:13px;">← 管理トップへ</a>
            </div>
            <input type="text" id="repSearchBox" oninput="filterReports()" placeholder="作品名・カテゴリー・会員ID・内容で検索" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;margin-bottom:16px;font-size:14px;">
            ${repHtml}
            <script>
              function filterReports(){const kw=document.getElementById("repSearchBox").value.toLowerCase().trim();document.querySelectorAll(".rep-card").forEach(c=>{c.style.display=(!kw||c.dataset.kw.includes(kw))?"block":"none";});}
              async function purgeIllustPage(illustId,title){if(!confirm("対象の画像ページ「"+title+"」をサーバーから完全に抹消しますか？（元に戻せません）"))return;const r=await fetch("/api/illusts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"admin_delete",key:"${ADMIN_KEY}",id:illustId})});if(r.ok)alert("画像ページを完全に削除しました！");}
              async function dismissReport(repId){if(!confirm("この通報ログを消去しますか？"))return;const r=await fetch("/api/illusts/report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"delete_report",key:"${ADMIN_KEY}",id:repId})});if(r.ok)location.reload();}
            </script>
          </body></html>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      } catch (err) {
        return new Response("通報センターエラー: " + err.message, { status: 500 });
      }
    }


    // ★会員専用ページ（URL: /my_page_会員の名前）
    if (url.pathname.startsWith("/my_page_")) {
      const targetName = decodeURIComponent(url.pathname.replace("/my_page_", "")).trim();
      const users = await (await stub.fetch(new Request(`https://dummy/api/users?key=${ADMIN_KEY}`))).json();
      const member = users.find((u) => u.username === targetName);


      if (!member) {
        return new Response(
          `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ページが見つかりません</title><link rel="icon" href="/icon.png?v=3" type="image/png"></head><body style="font-family:sans-serif;text-align:center;padding:60px 20px;background:#fff8f0;"><h2>404 - 会員ページが見つかりません</h2><p>指定されたユーザー「${targetName.replace(/</g, "&lt;")}」は存在しないか、まだ登録されていません。</p><a href="/" style="color:#e65100;font-weight:bold;">トップページへ戻る</a></body></html>`,
          { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      }


      const roleMap = { client: "依頼者", creator: "クリエイター", both: "依頼者・クリエイター両方" };
      const safeName = member.username.replace(/</g, "&lt;");
      const safeRole = roleMap[member.role] || "会員";
      const memberIllusts = await (await stub.fetch(new Request(`https://dummy/api/illusts?author=${encodeURIComponent(member.username)}`))).json();

      const galleryHtml = memberIllusts.length === 0
        ? `<div class="gallery-empty">まだ投稿されたスタンプイラストはありません。</div>`
        : `<div class="mp-grid">` + memberIllusts.map((il) => `
            <div class="mp-card">
              <button type="button" class="mp-del-btn" data-owner-uid="${member.uid}" onclick="deleteMyIllust(event, '${il.id}', '${il.title.replace(/'/g, "\\'")}')" title="作品を削除">🗑️</button>
              <a href="/illust_detail.html?id=${encodeURIComponent(il.id)}" class="mp-link">
                <img src="${il.mainImage}" class="mp-thumb" alt="${il.title.replace(/"/g, "&quot;")}" loading="lazy">
                <div class="mp-name">${il.title.replace(/</g, "&lt;")}</div>
              </a>
            </div>
          `).join("") + `</div>`;

      return new Response(
        `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeName} さんの会員ページ | HookupStickers</title><link rel="icon" href="/icon.png?v=5" type="image/png"><style>
          body{font-family:sans-serif;background:#fff8f0;margin:0;padding:0 16px 40px;color:#2b1d12}
          .wrap{max-width:960px;margin:0 auto}
          .profile-card{background:#fff;border:1px solid #ffe0b2;border-radius:16px;padding:16px 20px;box-shadow:0 4px 14px rgba(230,81,0,0.08);margin:16px 0 20px;z-index:50}
          @media (max-width: 768px){.profile-card{position:sticky;top:0;margin:0 -16px 16px;border-radius:0 0 16px 16px;border-top:none;padding:12px 16px}}
          .badge{display:inline-block;background:#fff3e0;color:#e65100;border:1px solid #ffcc80;font-size:11px;font-weight:bold;padding:3px 10px;border-radius:20px;margin-bottom:4px}
          .title{font-size:20px;font-weight:bold;margin:0 0 4px}
          .url-box{background:#fff8f0;border:1px solid #ffe0b2;padding:6px 10px;border-radius:8px;font-size:11px;color:#5d4037;word-break:break-all;margin-top:8px}
          .section-card{background:#fff;border:1px solid #ffe0b2;border-radius:16px;padding:18px;margin-bottom:20px}
          .mp-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
          @media (max-width: 768px){.mp-grid{grid-template-columns:repeat(3,1fr);gap:8px}}
          .mp-card{position:relative;background:#fffdf9;border:1px solid #ffe0b2;border-radius:12px;padding:6px}
          .mp-link{text-decoration:none;color:inherit;display:block}
          .mp-thumb{width:100%;aspect-ratio:1/1;object-fit:contain;border-radius:8px;display:block}
          .mp-name{font-size:11px;font-weight:bold;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
          .mp-del-btn{display:none;position:absolute;top:4px;right:4px;z-index:5;background:rgba(198,40,40,0.9);color:#fff;border:none;border-radius:50%;width:22px;height:22px;font-size:11px;line-height:22px;padding:0;cursor:pointer;text-align:center}
          .gallery-empty{border:2px dashed #ffcc80;border-radius:12px;padding:36px 16px;text-align:center;color:#8d6e63;font-size:13px}
          .nav-links{display:flex;gap:12px;justify-content:center;margin-top:20px}
          .btn{display:inline-block;padding:10px 20px;border-radius:20px;text-decoration:none;font-weight:bold;font-size:14px;background:#e65100;color:#fff}
          .btn-sub{background:#3e2723}
        </style></head><body><div class="wrap">
          <div class="profile-card">
            <span class="badge">${safeRole}</span>
            <h1 class="title">👤 ${safeName} さんのマイページ</h1>
            <p style="font-size:12px;color:#795548;margin:0;">投稿作品数：${memberIllusts.length}件 ｜ 登録日：${member.date || "登録済み"}</p>
            <div class="url-box">専用URL：${url.origin}/my_page_${encodeURIComponent(member.username)}</div>
          </div>
          <div class="section-card">
            <h2 style="font-size:17px;margin:0 0 14px;">🎨 投稿スタンプイラスト一覧（全${memberIllusts.length}件）</h2>
            ${galleryHtml}
          </div>
          <div class="nav-links"><a href="/" class="btn">トップページへ</a><a href="/post_illust.html" class="btn btn-sub">＋ 新しく投稿する</a></div>
        </div>
        <script>
          let loginUser = null;
          try { loginUser = JSON.parse(localStorage.getItem("site_user") || "null"); } catch(e) {}
          if (loginUser && loginUser.uid) {
            document.querySelectorAll(".mp-del-btn").forEach(btn => {
              if (btn.dataset.ownerUid === loginUser.uid) btn.style.display = "block";
            });
          }
          async function deleteMyIllust(e, id, title) {
            e.preventDefault();
            e.stopPropagation();
            if (!confirm("【確認】作品「" + title + "」を削除しますか？\\n\\n※一度削除するとデータを元に戻すことはできません。\\n本当に削除する場合は「OK」、取り消す場合は「キャンセル」を押してください。")) return;
            const res = await fetch("/api/illusts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "user_delete", id: id, uid: loginUser.uid })
            });
            if (res.ok) { alert("作品を削除しました。"); location.reload(); }
            else { alert("削除に失敗しました。"); }
          }
        </script></body></html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }


    // ★リアルタイムユーザー名重複チェックAPI
    if (url.pathname === "/api/check-username") {
      const name = (url.searchParams.get("name") || "").trim();
      if (!name) {
        return new Response(JSON.stringify({ available: false }), { headers: { "Content-Type": "application/json" } });
      }
      const existingUsers = await (await stub.fetch(new Request(`https://dummy/api/users?key=${ADMIN_KEY}`))).json();
      const isDuplicate = existingUsers.some(
        (u) => u.username && u.username.toLowerCase() === name.toLowerCase()
      );
      return new Response(JSON.stringify({ available: !isDuplicate }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.pathname === "/favicon.ico") {
      return Response.redirect(`${url.origin}/icon.png`, 302);
    }

    return env.ASSETS.fetch(request);
  },
};



