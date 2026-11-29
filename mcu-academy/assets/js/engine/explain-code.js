/* ==========================================================
   CodeExplain：单片机代码的本地释义引擎
   输出：{ features[], rows[], stat{} }
   认识 HAL 库、标准库、51 寄存器、中断、位操作等常见写法
   ========================================================== */
(function () {
  "use strict";

  /* ---------------- 特性库（单片机优先，通用 C 兜底） ---------------- */
  const FEATURES = [
    { name: "GPIO 初始化（HAL）", re: /GPIO_InitTypeDef|HAL_GPIO_Init\s*\(/,
      desc: "配置引脚的模式、上拉/下拉和速度，是所有 IO 操作的第一步。",
      tip: "结构体成员不赋值就是随机值，五个成员（Pin/Mode/Pull/Speed/Alternate）都要填。" },
    { name: "GPIO 读写（HAL）", re: /HAL_GPIO_(WritePin|ReadPin|TogglePin)\s*\(/,
      desc: "写引脚电平、读引脚输入、翻转电平，HAL 库的三个基础函数。",
      tip: "参数顺序是（端口, 引脚, 电平），端口在前、引脚在后，写反了编译能过但行为不对。" },
    { name: "时钟使能", re: /__HAL_RCC_\w+_CLK_ENABLE|RCC_APB[12]PeriphClockCmd/,
      desc: "STM32 的外设默认不给时钟，先开时钟，后面的寄存器操作才有效。",
      tip: "「配置了 GPIO 却没反应」，九成是忘了使能时钟。" },
    { name: "外部中断 / EXTI", re: /EXTI|EXTI\d+_IRQHandler|HAL_GPIO_EXTI_(Callback|IRQHandler)/,
      desc: "引脚电平跳变触发中断，比轮询按键高效得多。",
      tip: "中断里只置标志位，不要延时、不要打印；中断名必须是 startup 文件里的名字，差一个字母都不触发。" },
    { name: "定时器 / TIM", re: /\bTIM\d|HAL_TIM_(Base_Start|PWM_Start|PeriodElapsedCallback)|TIM_TimeBaseInit/,
      desc: "按设定周期产生更新事件或 PWM 波形，是呼吸灯、秒计时、电机调速的基础。",
      tip: "定时周期 = (PSC+1)×(ARR+1)/时钟频率。PSC 和 ARR 都要减 1，这是最常算错的地方。" },
    { name: "PWM 输出", re: /PWM|__HAL_TIM_SET_COMPARE|TIM_OC\d?Init|TIM_OCxInit/,
      desc: "通过比较值改变占空比，用来调光、调速、驱动舵机。",
      tip: "占空比 = CCR / (ARR+1)。改占空比只需更新比较值，不用重配定时器。" },
    { name: "串口 / UART", re: /\bUSART\d|HAL_UART_(Transmit|Receive)|UART_Init|SCON|SBUF|TI\b|RI\b/,
      desc: "最常见的调试与通信接口，printf 重定向后可以直接打印变量。",
      tip: "两边波特率必须一致；中断接收要记得重新使能接收中断，否则只收到一个字节。" },
    { name: "printf 重定向", re: /fputc|__io_putchar|PUTCHAR_PROTOTYPE/,
      desc: "重写 fputc 把 printf 的输出导向串口，调试效率翻倍。",
      tip: "Keil 里还要勾选 Use MicroLIB，否则 printf 可能卡住。" },
    { name: "ADC 采样", re: /\bADC\d|HAL_ADC_(Start|GetValue|PollForConversion)|ADC_Init/,
      desc: "把模拟电压转成数字量，读电位器、光敏、温度都靠它。",
      tip: "12 位 ADC 的满量程是 4095 不是 4096；换算电压要除以分辨率再乘参考电压。" },
    { name: "I2C 通信", re: /\bI2C\d?|HAL_I2C_(Mem_Write|Mem_Read|Master_Transmit)|Start\(\)|Ack\(\)/,
      desc: "两线制总线（SCL/SDA），接 OLED、EEPROM、传感器。",
      tip: "I2C 必须接上拉电阻；时序函数里的延时太短会读不到 ACK。" },
    { name: "SPI 通信", re: /\bSPI\d?|HAL_SPI_(Transmit|Receive)/,
      desc: "高速四线总线，驱动屏幕、Flash、无线模块常用。",
      tip: "CPOL/CPHA 要和从机手册一致，错了能通信但数据全错。" },
    { name: "中断服务函数（51）", re: /interrupt\s+\d|void\s+\w+\s*\(\s*\)\s*interrupt/,
      desc: "Keil C51 的中断写法：函数后跟 interrupt 中断号，中断号对应向量表位置。",
      tip: "中断函数不能有参数、不能有返回值，也不能被别的函数直接调用。" },
    { name: "特殊功能寄存器 sfr/sbit", re: /\b(sfr|sbit)\s+\w+/,
      desc: "51 单片机把寄存器映射到固定地址，sbit 还能精确到某一位，比如 P1^0。",
      tip: "sbit 定义的是「位的别名」，写 P1_0 = 0 就是拉低 P1.0，没有函数调用开销。" },
    { name: "volatile 变量", re: /\bvolatile\b/,
      desc: "告诉编译器这个变量随时可能被外部（中断/硬件）改变，禁止优化掉读取。",
      tip: "中断和主循环共享的变量不加 volatile，主循环可能永远读到旧值。" },
    { name: "位操作", re: /<<|>>|&\s*~?|\|=|\^=/,
      desc: "配置寄存器的基本功：置位 |=，清零 &= ~，翻转 ^=，判断用 &。",
      tip: "位运算优先级低于比较，if (port & 0x01 == 1) 是错的，要写成 if ((port & 0x01) == 1)。" },
    { name: "软件延时", re: /void\s+[Dd]elay|for\s*\(.*\)\s*;\s*\/\/?\s*延时|_nop_\(\)/,
      desc: "用空循环或 __NOP() 消耗时间，简单但不精确。",
      tip: "开编译优化后空循环可能被删掉，关键延时建议用定时器或加 volatile。" },
    { name: "看门狗", re: /IWDG|WWDG|WDT|喂狗|FeedDog|CLR\s+WDTRST/i,
      desc: "程序跑飞时自动复位芯片的保险丝，主循环里要定期喂狗。",
      tip: "喂狗太频繁看门狗没意义，忘了喂狗会莫名重启——排查「设备自己重启」先查这里。" },
    { name: "低功耗模式", re: /\b(PWR|SLEEP|STOP|STANDBY|WFI|__WFI|PCON\s*\|)/i,
      desc: "让 CPU 睡觉省电，靠中断唤醒，电池设备必备。",
      tip: "进低功耗前把不用的外设时钟关掉，否则省电效果大打折扣。" },
    { name: "状态机", re: /\benum\s+\w*State|switch\s*\(\s*state\s*\)|STATE_\w+/,
      desc: "用状态变量 + switch 组织流程，是按键扫描、菜单、协议解析的标准写法。",
      tip: "状态转移尽量集中在 switch 里，别在多个函数里各自修改状态变量。" },
    { name: "数码管/段码显示", re: /seg|SEG|段码|0x[0-9A-Fa-f]{2}\s*;\s*\/\/?\s*\d/,
      desc: "把数字映射成七段码查表显示，静态扫描或动态扫查轮询。",
      tip: "共阴和共阳的段码表互为取反，抄代码前先确认硬件。" },
    { name: "按键扫描/消抖", re: /key|KEY|按键|10ms|消抖/,
      desc: "机械按键按下会抖动 5~20ms，直接读会误判成多次按键。",
      tip: "用「延时消抖 + 松手检测」或状态机扫描；中断方式别忘了外部中断只触发一次的问题。" },
    { name: "SysTick", re: /SysTick|HAL_GetTick|uwTick/,
      desc: "内核自带的 24 位倒计时，HAL_Delay 和时基都靠它。",
      tip: "把 SysTick 中断优先级调太低，HAL_Delay 在中断里会死锁。" },
    { name: "宏定义 #define", re: /^\s*#\s*define\s+\w+/m,
      desc: "预处理器文本替换，单片机里常用来定义引脚、寄存器和常数表。",
      tip: "带参宏的参数要加括号；引脚定义集中放一个头文件，换板子只改一处。" },
    { name: "指针", re: /\*\s*\w+|\b\w+\s*=\s*&\w+/,
      desc: "访问寄存器、缓冲区和回调函数都靠指针。",
      tip: "把外设结构体地址交给库函数后，那个结构体不能是局部变量，函数返回就没了。" },
    { name: "结构体", re: /\bstruct\s+\w+\s*\{|typedef\s+struct/,
      desc: "GPIO_InitTypeDef、TIM_HandleTypeDef 这些句柄全是结构体。",
      tip: "结构体传参传指针，别整块拷贝。" },
    { name: "switch 分支", re: /\bswitch\s*\(/,
      desc: "按键处理、命令解析、状态机的首选结构。",
      tip: "case 记得 break，否则会穿透到下一个分支。" },
    { name: "for / while 循环", re: /\bfor\s*\(|\bwhile\s*\(/,
      desc: "扫描数码管、轮询按键、填充缓冲区都离不开循环。",
      tip: "轮询标志位时加超时，防止外设异常导致死循环。" },
    { name: "数组", re: /\b\w+\s*\[\s*\d*\s*\]/,
      desc: "段码表、波形表、日志缓冲区的载体。",
      tip: "查表前先判断下标范围，越界在单片机上会读到无关内存。" },
    { name: "main 主函数", re: /\bint\s+main\s*\(/,
      desc: "上电入口：先初始化外设，再进入主循环。",
      tip: "初始化代码不要写进 while(1) 里，每次循环都重新初始化是很常见的低级错误。" }
  ];

  /* ---------------- 逐行说明 ---------------- */
  function noteFor(raw, ctx) {
    const t = raw.trim();
    if (!t) return "";
    if (/^\/\//.test(t)) return "注释";
    if (/^\/\*/.test(t)) return "块注释开始";
    if (/^\*\/$/.test(t)) return "块注释结束";
    if (/^#\s*include/.test(t)) {
      const m = t.match(/[<"]([^>"]+)[>"]/);
      return "引入头文件 " + (m ? m[1] : "");
    }
    if (/^#\s*define/.test(t)) {
      const m = t.match(/#\s*define\s+(\w+)/);
      return "定义宏 " + (m ? m[1] : "") + "（编译前文本替换）";
    }
    if (/\b(sfr|sbit)\s+/.test(t)) return "把寄存器/位映射成可读的名字";
    if (/__HAL_RCC_\w+_CLK_ENABLE\s*\(\s*\)/.test(t)) return "使能外设时钟，不开时钟寄存器写不进去";
    if (/RCC_APB\w*PeriphClockCmd/.test(t)) return "使能外设时钟（标准库写法）";
    if (/GPIO_InitTypeDef\s+\w+/.test(t)) return "定义 GPIO 初始化结构体";
    if (/GPIO_StructInit|HAL_GPIO_Init\s*\(/.test(t)) return "把结构体里的配置写进 GPIO 寄存器";
    if (/GPIO_Mode|GPIO_PIN|GPIO_SPEED/.test(t) && /=/.test(t)) return "设置结构体成员：模式 / 引脚 / 上下拉 / 速度";
    if (/HAL_GPIO_WritePin\s*\(/.test(t)) {
      const m = t.match(/WritePin\s*\(\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)/);
      return "把 " + (m ? m[1] + " 的 " + m[2] : "引脚") + " 设为 " + (m ? m[3] : "给定电平");
    }
    if (/HAL_GPIO_TogglePin/.test(t)) return "翻转引脚电平";
    if (/HAL_GPIO_ReadPin/.test(t)) return "读取引脚输入电平";
    if (/HAL_GPIO_EXTI_Callback|IRQHandler\s*\(/.test(t)) return "中断服务函数：硬件事件触发时自动执行";
    if (/\bint\s+main\s*\(/.test(t)) return "上电入口：先初始化，再进主循环";
    if (/SysTick_Config|HAL_Init\s*\(/.test(t)) return "初始化系统时基";
    if (/\b(USART|UART)\w*_Init|MX_\w+_Init\s*\(/.test(t)) return "初始化外设";
    if (/HAL_TIM_Base_Start_IT|HAL_TIM_PWM_Start/.test(t)) return "启动定时器（中断/PWM 模式）";
    if (/__HAL_TIM_SET_COMPARE/.test(t)) return "修改 PWM 比较值，即改变占空比";
    if (/HAL_ADC_Start|PollForConversion/.test(t)) return "启动 ADC 转换并等待完成";
    if (/HAL_ADC_GetValue/.test(t)) return "读取最近的 ADC 转换结果";
    if (/HAL_UART_Transmit/.test(t)) return "串口发送数据";
    if (/\bDelay|delay|_ms\b/.test(t) && /\(|;/.test(t)) return "软件延时（不精确，用时序要求高的场合要换定时器）";
    if (/\|=\s*\(?\s*1\s*<</.test(t)) return "把某一位置 1";
    if (/&=\s*~\s*\(?\s*1\s*<</.test(t)) return "把某一位清 0";
    if (/\^=\s*\(?\s*1\s*<</.test(t)) return "把某一位翻转";
    if (/\bif\s*\(\s*\w+\s*&/.test(t)) return "测试某一位是否为 1";
    if (/->ODR|->BSRR|->IDR/.test(t)) return "直接操作端口寄存器";
    if (/\bP[0-3]\s*\^?\s*\d*\s*=/.test(t)) return "操作 51 端口引脚电平";
    if (/^return\b/.test(t)) return "返回并结束函数";
    if (/^for\s*\(/.test(t)) return "循环执行一段固定次数的操作";
    if (/^while\s*\(/.test(t)) return "条件成立就重复执行";
    if (/^if\s*\(/.test(t)) return "条件判断";
    if (/^else/.test(t)) return "上面条件不成立时执行";
    if (/^switch\s*\(/.test(t)) return "多路分支（常用于状态机）";
    if (/^case\b/.test(t)) return "匹配到该值时执行";
    if (/^break\s*;/.test(t)) return "跳出当前分支/循环";
    if (/\{\s*$/.test(t)) return "代码块开始";
    if (/^\}\s*;?$/.test(t)) return "代码块结束";
    if (/^printf\s*\(|^sprintf\s*\(/.test(t)) return "格式化输出";
    if (/^\w+\s*\+\+|^\w+\s*--/.test(t)) return "计数/推进下标";
    if (/^\w+\s*=\s*[^=;]+;$/.test(t)) {
      const m = t.match(/^(\w+)\s*=\s*([^;]+);$/);
      return "把 " + (m ? m[2] : "表达式") + " 赋给 " + (m ? m[1] : "变量");
    }
    if (/^\w+\s*\(.*\)\s*;$/.test(t)) return "调用函数";
    return "";
  }

  function rowsOf(code) {
    const lines = code.split("\n");
    const rows = [];
    let inBlock = false;
    lines.forEach((raw, i) => {
      const t = raw.trim();
      if (!t) return;
      if (/^\/\*/.test(t) && !/\*\//.test(t)) inBlock = true;
      if (/\*\//.test(t)) inBlock = false;
      if (rows.length < 200) {
        rows.push({ n: i + 1, code: raw.replace(/\t/g, "    ").slice(0, 120), note: noteFor(raw, { inBlock: inBlock }) });
      }
    });
    return rows;
  }

  function analyze(code) {
    const src = String(code || "");
    const features = [];
    const seen = {};
    FEATURES.forEach((f) => {
      const m = src.match(f.re);
      if (!m || seen[f.name]) return;
      seen[f.name] = true;
      features.push({
        name: f.name,
        hit: (m[0] || "").trim().replace(/\s+/g, " ").slice(0, 46),
        desc: f.desc,
        tip: f.tip
      });
    });

    const rows = rowsOf(src);
    const lines = src.split("\n");
    const stat = {
      lines: lines.filter((l) => l.trim() && !/^\s*\/\//.test(l)).length,
      comment: lines.filter((l) => /^\s*(\/\/|\/\*|\*)/.test(l)).length
    };

    return { features: features, rows: rows, stat: stat };
  }

  window.CodeExplain = { analyze: analyze };
})();
