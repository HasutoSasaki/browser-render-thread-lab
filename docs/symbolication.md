# 関数名に直す手順

配布版の Chrome と Firefox は関数名を消しているので、`sample` の出力には「どのファイルの、先頭から何バイト目か」しか残りません。各社が公開している関数名のファイルで、あとから関数名に直しました。測り直しはしていません。

どちらも、記録の下のほうの `Binary Images` に、読み込んでいたファイルとビルドの識別子（UUID）が出ています。関数名のファイルは、この UUID が一致するものを使います。

## Chrome（dSYM と atos）

1. Google が配っている dSYM を落とす。Chrome 158.0.8127.89（arm64）なら `googlechrome-158.0.8127.89-arm64-dsym.tar.bz2`（`https://dl.google.com/chrome/mac/stable/dsym/` にある。Chromium の `tools/mac/download_symbols.py` が使う場所）。圧縮で約 2.7GB、展開で約 8.4GB あるので、このリポジトリには入れていない
2. `dwarfdump --uuid` で、dSYM の UUID が記録の `com.google.Chrome.framework` の UUID と一致することを確かめる
3. `symcomp.py` に、記録・dSYM の中の DWARF ファイル・スレッド名を渡す。中で `atos -arch arm64 -o <DWARF> -l <読み込み位置> <番地…>` を呼んで関数名に直し、待ち（`kevent64`）以外で終わる呼び出しの道筋を回数の多い順に出す

```bash
gunzip -k talk-2026-12/logs/sp-chrome-n1-1/raw/*.gz
python3 talk-2026-12/scripts/symcomp.py talk-2026-12/logs/sp-chrome-n1-1/raw/<Renderer の pid>.txt \
  "<展開先>/Google Chrome Framework.dSYM/Contents/Resources/DWARF/Google Chrome Framework" Compositor
python3 talk-2026-12/scripts/tickcount.py <同じ引数>   # TransformAnimationCurve::Tick を通った回数
python3 talk-2026-12/scripts/kw.py <同じ引数>          # 道筋を「アニメーションを進める」「絵を出す」などに分けて数える
```

## Firefox（Mozilla のシンボルサーバ）

`symbolicate.mjs` が、Mozilla の公開シンボルサーバ（`https://symbolication.services.mozilla.com/symbolicate/v5`）に問い合わせます。ダウンロードは要りません。送るのは、ファイル名 `XUL`、識別子（UUID のハイフンを除いて末尾に `0`）、先頭からのバイト数だけです。記録に残るのは「戻り先」の番地なので、1 引いて送り、呼び出した側の関数を引きます。

```bash
gunzip -k talk-2026-12/logs/sp-firefox-n1-1/raw/*.gz
node talk-2026-12/scripts/symbolicate.mjs talk-2026-12/logs/sp-firefox-n1-1/raw/<GPU プロセスの pid>.txt WRRenderBackend
```

## Safari

Safari（`WindowServer` の Core Animation）は macOS に含まれる仕組みなので、関数名が最初から出ます。`count-func.py` で `CA::Render::AnimationEvaluator` などが出た回数を数えています。
