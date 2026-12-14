---
title: "The Android app checks the local server proves the launch token before opening it, and status pages avoid loadData"
author: Parkjaehyeon12354
date: 2026-12-14
branch: master
cost: { minutes: 22, tokens: 190688 }
id: l-5c61dade
scope: repo
status: active
src: agent
touches:
  - android/app/src/main/java/io/github/parkjaehyeon12354/localchat/MainActivity.java
  - server.py
  - README.md
  - android/.gitignore
  - android/app/build.gradle
  - android/app/src/main/AndroidManifest.xml
  - android/app/src/main/python/android_main.py
  - android/app/src/main/res/drawable/ic_launcher_bg.xml
  - android/app/src/main/res/drawable/ic_launcher_fg.xml
  - android/app/src/main/res/mipmap/ic_launcher.xml
---

## Decided
- Before loading the page (and handing the WebView its token cookie), the app sends a random nonce to the server on 8787 and only proceeds if the answer is HMAC-SHA256(launch token, nonce). Another app that grabbed 8787 first can't answer, so it never gets the cookie; the app shows a "port in use" message instead.
- If the embedded server itself can't bind 8787, it shows the same message rather than a raw OSError.

## Tried and ruled out
- Trusting "port is open" as "our server is up": a squatting app would have received the cookie.

## Watch out
- WebView.loadData treats its text as a URL, so a '#' (any CSS colour) cuts the page off and it renders blank. All status pages go through loadDataWithBaseURL.
- To test squatting on a device: run a toybox nc listener on 127.0.0.1:8787 from adb shell, then launch the app.

In the code:
- MainActivity.java: hello() (nonce/HMAC check), note() (status pages), PORT_TAKEN.
- server.py: the /__hello?n= branch in Handler.parse_request.
