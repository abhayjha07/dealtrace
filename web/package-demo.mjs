import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
const target = "dist-demo/";
copyFileSync("../demo/fictional.bin", target + "fictional.bin");
for (const file of ["D101", "IN00003", "models", "forecast"])
  copyFileSync("../docs/release/" + file + ".pdf", target + file + ".pdf");
const licenses = [
  "react/LICENSE",
  "react-dom/LICENSE",
  "scheduler/LICENSE",
  "lucide-react/LICENSE",
  "@fontsource-variable/inter/LICENSE",
  "echarts/LICENSE",
  "echarts/NOTICE",
  "echarts/licenses/LICENSE-d3",
  "zrender/LICENSE",
  "tslib/LICENSE.txt",
  "tslib/CopyrightNotice.txt",
];
writeFileSync(
  target + "notices.txt",
  licenses
    .map((path) => path + "\n\n" + readFileSync("node_modules/" + path, "utf8"))
    .join("\n\n") +
    "\n\n" +
    readFileSync("../docs/bitstream-vera-license.txt", "utf8"),
);
writeFileSync(target + ".nojekyll", "");
