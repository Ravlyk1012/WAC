// =====================================================
// WAC Prototype 2.0
// D3.js Interactive Classification Atlas
// =====================================================


// =====================================================
// 1. 基本設定
// =====================================================

// ノード・枝線の基本色

const WAC_COLOR = "#465565";


// ノードの大きさ

const NODE_RADIUS = {
    center: 15,
    portal: 10,
    normal: 7
};


// ノード間の基本距離

const NODE_SPACING = 115;


// 現在中心に表示しているノード

let currentCenter = null;


// D3.jsの描画要素

let svg;
let viewport;
let zoomBehavior;


// 現在表示しているノード

let visibleNodes = [];

// ==============================
// アニメーション管理
// ==============================

// 現在実行中のアニメーションID

let animationFrameId = null;


// アニメーション開始時刻

const animationStart = performance.now();


// =====================================================
// 2. JSONの読み込み
// =====================================================

window.addEventListener("DOMContentLoaded", async () => {

    try {

        // 読み込み対象ファイル一覧を取得

        const response = await fetch("data/language.json");

        if (!response.ok) {
            throw new Error("language.json の取得に失敗");
        }

        const listData = await response.json();


        // 全ノードJSONを並列読み込み

        const dataList = await Promise.all(

            listData.languages.map(async file => {

                const res = await fetch(`data/${file}`);

                if (!res.ok) {
                    throw new Error(`${file} の取得に失敗`);
                }

                return await res.json();

            })

        );


        // 既存の nodes / nodeMap に登録

        dataList.forEach(node => {

            nodes.push(node);

            nodeMap[node.node_key] = node;

        });


        // ルートノードを取得

        const root = nodes.find(node => !node.parent);

        if (!root) {
            throw new Error("ルートノードがありません");
        }


        // D3.js描画領域を準備

        initializeD3();


        // 最初の中心ノードを表示

        showTree(root);


        // ボタンの設定

        initializeNavigation();

    }

    catch (error) {

        console.error("WAC初期化エラー:", error);

    }

});


// =====================================================
// 3. D3.js描画領域の初期化
// =====================================================

function initializeD3() {

    const container = d3.select("#tree");


    // SVG描画領域を作成

    svg = container
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%");


    // ツリー全体を格納するグループ
    // パン・ズーム操作では、このグループ全体を動かす

    viewport = svg.append("g");


    // パン・ズーム操作を設定

    zoomBehavior = d3.zoom()

        .scaleExtent([0.35, 3])

        .on("zoom", event => {

            viewport.attr(
                "transform",
                event.transform
            );

        });


    svg.call(zoomBehavior);

}


// =====================================================
// 4. 表示対象ノードの取得
// =====================================================

// 中心ノードから子孫をたどる。
// 次の view_center に到達したら、
// そのノードを表示して探索を停止する。

function getVisibleTree(centerNode) {

    function buildBranch(node, isRoot = false) {

        const result = {
            ...node,
            children: []
        };


        // 中心ではない view_center ノードは
        // ここから先を展開しない

        if (!isRoot && node.view_center === true) {

            return result;

        }


        // 直接の子ノードを取得

        const children = nodes

            .filter(n => n.parent === node.node_key)

            .sort((a, b) =>

                (a.display_order ?? 9999)
                -
                (b.display_order ?? 9999)

            );


        // 子孫を再帰的に取得

        result.children = children.map(child =>

            buildBranch(child)

        );


        return result;

    }


    return buildBranch(centerNode, true);

}


// =====================================================
// 5. 系統樹の表示
// =====================================================

function showTree(centerNode) {

    currentCenter = centerNode;


    // 現在の描画を削除

    viewport.selectAll("*").remove();


    // 表示対象の階層データを取得

    const treeData = getVisibleTree(centerNode);


    // D3.jsの階層データに変換

    const root = d3.hierarchy(treeData);


    // 放射状ツリーの配置計算

    const radius = Math.max(
        240,
        root.height * NODE_SPACING
    );


    const layout = d3.tree()

        .size([2 * Math.PI, radius])

        .separation((a, b) =>

            a.parent === b.parent ? 1 : 1.5

        );


    layout(root);


    visibleNodes = root.descendants();

    // ==============================
    // 各ノードに番号を割り当てる
    // 浮遊アニメーションの位相をずらすため
    // ==============================

    visibleNodes.forEach((node, index) => {

        node.index = index;

    });


    // 枝線の描画

    drawLinks(root);


    // ノードの描画

    drawNodes(root);


    // 表示領域の中心へ移動

    recenterView();


    // 戻るボタンの表示更新

    updateBackButton();

}


// =====================================================
// 6. 座標変換
// =====================================================

// D3.jsの放射状座標を
// SVGのXY座標へ変換する。

function getPosition(node) {

    const angle = node.x - Math.PI / 2;

    return {

        x: Math.cos(angle) * node.y,

        y: Math.sin(angle) * node.y

    };

}


// =====================================================
// 7. 枝線の描画
// =====================================================

function drawLinks(root) {

    const linkGroup = viewport
        .append("g")
        .attr("class", "links");


    linkGroup
        .selectAll("line")
        .data(root.links())
        .join("line")

        .attr("class", "tree-link")

        .attr("stroke", WAC_COLOR)

        .attr("stroke-width", 1.2)

        .attr("stroke-opacity", 0.6);

}


// =====================================================
// 8. ノードの描画
// =====================================================

function drawNodes(root) {

    const nodeGroup = viewport
        .append("g")
        .attr("class", "nodes");


    // 各ノードのグループを作成

    const groups = nodeGroup

        .selectAll("g.node")

        .data(root.descendants())

        .join("g")

        .attr("class", "node")

        .style("cursor", "pointer");


    // ノードの種類を判定

    groups.each(function(d) {

        d.isCenter = d.depth === 0;

        d.isPortal =
            !d.isCenter &&
            d.data.view_center === true;

        d.hovered = false;

    });


    // 円の描画

    groups.append("circle")

        .attr("class", "node-circle")

        .attr("r", d => {

            if (d.isCenter) {
                return NODE_RADIUS.center;
            }

            if (d.isPortal) {
                return NODE_RADIUS.portal;
            }

            return NODE_RADIUS.normal;

        })

        .attr("fill", d =>

            d.isPortal ? "white" : WAC_COLOR

        )

        .attr("stroke", WAC_COLOR)

        .attr("stroke-width", 2);


    // ラベルの描画

    groups.each(function(d) {

        const group = d3.select(this);

        drawNodeLabel(group, d.data);

    });


    // マウスオーバー

    groups.on("mouseenter", function(event, d) {

        d.hovered = true;

        d3.select(this)
            .select("circle")
            .transition()
            .duration(180)
            .attr(
                "r",
                getNodeRadius(d) * 1.15
            );

    });


    // マウスアウト

    groups.on("mouseleave", function(event, d) {

        d.hovered = false;

        d3.select(this)
            .select("circle")
            .transition()
            .duration(180)
            .attr(
                "r",
                getNodeRadius(d)
            );

    });


    // クリック操作

    groups.on("click", function(event, d) {

        event.stopPropagation();

        handleNodeClick(d);

    });


    // アニメーション開始

    startFloatingAnimation();

}


// =====================================================
// 9. ノードの大きさ
// =====================================================

function getNodeRadius(d) {

    if (d.isCenter) {
        return NODE_RADIUS.center;
    }

    if (d.isPortal) {
        return NODE_RADIUS.portal;
    }

    return NODE_RADIUS.normal;

}


// =====================================================
// 10. ノード名と画像
// =====================================================

function drawNodeLabel(group, node) {

    const label = group
        .append("g")
        .attr("class", "node-label")
        .attr("transform", "translate(22, 0)");


    let textOffset = 0;


    // 画像がある場合だけ表示

    if (node.flag_image) {

        label.append("image")

            .attr("href", node.flag_image)

            .attr("width", 20)

            .attr("height", 14)

            .attr("x", 0)

            .attr("y", -7);


        textOffset = 26;

    }


    // ノード名

    label.append("text")

        .attr("x", textOffset)

        .attr("y", 5)

        .attr("font-size", 14)

        .attr("fill", WAC_COLOR)

        .text(node.name);

}


// =====================================================
// 11. ノードのクリック処理
// =====================================================

function handleNodeClick(d) {

    const node = nodeMap[d.data.node_key];


    // 現在の中心ノードならカード表示

    if (d.isCenter) {

        showCard(node);

        return;

    }


    // 移動可能ノードなら中心を切り替える

    if (d.isPortal) {

        showTree(node);

        return;

    }


    // 通常ノードならカード表示

    showCard(node);

}


// =====================================================
// 12. ふわふわアニメーション
// =====================================================

// 各ノードを基本座標の周囲で
// ゆっくり動かす。
// 中心ノードは動かさない。

function startFloatingAnimation() {

    // 前のアニメーションが残っていたら停止

    if (animationFrameId !== null) {

        cancelAnimationFrame(animationFrameId);

    }

    const groups = viewport.selectAll("g.node");


    function animate(now) {

        const time =
            (now - animationStart) / 1000;


        groups.each(function(d) {

            // 基本座標

            const base = getPosition(d);


            // 中心ノードは固定

            if (d.isCenter) {

                d.fx = 0;
                d.fy = 0;

            }


            // ホバー中は現在位置を維持

            else if (d.hovered) {

                return;

            }


            // ゆっくりした周期運動

            else {

                const phase = d.index * 1.7;

                d.fx = base.x
                    + Math.sin(time * 0.45 + phase) * 5;

                d.fy = base.y
                    + Math.cos(time * 0.38 + phase) * 5;

            }


            // 円とラベルを一緒に移動

            d3.select(this)

                .attr(
                    "transform",
                    `translate(${d.fx},${d.fy})`
                );

        });


        // 枝線も追従させる

        viewport.selectAll(".tree-link")

            .attr("x1", d => d.source.fx)

            .attr("y1", d => d.source.fy)

            .attr("x2", d => d.target.fx)

            .attr("y2", d => d.target.fy);


        animationFrameId = requestAnimationFrame(animate);

    }


    animationFrameId = requestAnimationFrame(animate);

}


// =====================================================
// 13. 中心へ戻る
// =====================================================

function recenterView() {

    const container =
        document.getElementById("tree");


    const width = container.clientWidth;

    const height = container.clientHeight;


    // SVGの原点を表示領域の中央に移動

    const transform = d3.zoomIdentity

        .translate(width / 2, height / 2);


    svg.transition()

        .duration(600)

        .call(
            zoomBehavior.transform,
            transform
        );

}


// =====================================================
// 14. 上位中心ノードを探す
// =====================================================

function getParentCenter(node) {

    let current = nodeMap[node.parent];


    while (current) {

        if (current.view_center === true) {

            return current;

        }


        current = nodeMap[current.parent];

    }


    return null;

}


// =====================================================
// 15. 戻るボタンの更新
// =====================================================

function updateBackButton() {

    const button =
        document.getElementById("back-button");


    const parent = getParentCenter(currentCenter);


    if (!parent) {

        button.hidden = true;

        return;

    }


    button.hidden = false;

    button.textContent =
        `← ${parent.name}に戻る`;

}


// =====================================================
// 16. ナビゲーションボタン
// =====================================================

function initializeNavigation() {

    // 上位中心ノードへ戻る

    document
        .getElementById("back-button")
        .addEventListener("click", () => {

            const parent =
                getParentCenter(currentCenter);

            if (parent) {

                showTree(parent);

            }

        });


    // 現在の中心を画面中央に戻す

    document
        .getElementById("recenter-button")
        .addEventListener("click", () => {

            recenterView();

        });

}