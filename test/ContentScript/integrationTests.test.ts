/*
 * Zed Attack Proxy (ZAP) and its related source files.
 *
 * ZAP is an HTTP/HTTPS proxy for assessing web application security.
 *
 * Copyright 2023 The ZAP Development Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import * as http from 'http';
import {By, Key, until, WebDriver} from 'selenium-webdriver';
import {dir, DirectoryResult, setGracefulCleanup} from 'tmp-promise';
import {HTTPPORT, JSONPORT, BROWSERNAME} from './constants';
import {ZapServer} from './ZapServer';
import {BaseDriver} from '../drivers/BaseDriver';
import {ChromeDriver} from '../drivers/ChromeDriver';
import {EdgeDriver} from '../drivers/EdgeDriver';
import {FirefoxDriver} from '../drivers/FirefoxDriver';
import {
  closeServer,
  getStaticHttpServer,
  reportEvent,
  reportObject,
  reportZestStatementClear,
  reportZestStatementClick,
  reportZestStatementClose,
  reportZestStatementComment,
  reportZestStatementLaunch,
  reportZestStatementScrollTo,
  reportZestStatementSendKeys,
  reportZestStatementSubmit,
  reportZestStatementSwitchToFrame,
  eventsProcessed,
  enableZapEvents,
  pageLoaded,
  focus,
  downloadScriptName,
  readDownloadedScript,
} from './utils';
import {DEFAULT_STATEMENT_DELAY} from '../../source/types/zestScript/ZestScript';

const testif = (condition: boolean): jest.It => (condition ? it : it.skip);

function integrationTests(
  browserName: string,
  _HTTPPORT: number,
  _JSONPORT: number
): void {
  let downloadsDir: DirectoryResult;
  let server: ZapServer;
  let httpServer: http.Server;
  const actualData = new Array<object>();
  let driver: BaseDriver;

  beforeEach(async () => {
    setGracefulCleanup();
    downloadsDir = await dir({
      prefix: 'zap-browser-extension',
      unsafeCleanup: true,
    });
    const downloadsDirPath = downloadsDir.path;

    actualData.length = 0;
    if (browserName === BROWSERNAME.FIREFOX) {
      driver = new FirefoxDriver(downloadsDirPath);
    } else if (browserName === BROWSERNAME.CHROME) {
      driver = new ChromeDriver(downloadsDirPath);
    } else {
      driver = new EdgeDriver(downloadsDirPath);
    }
    httpServer = getStaticHttpServer();
    httpServer.listen(_HTTPPORT, () => {});
    server = new ZapServer(actualData, _JSONPORT);
    await driver.configureExtension(_JSONPORT);
  });

  afterEach(async () => {
    await Promise.allSettled([
      driver?.close(),
      server?.close(),
      closeServer(httpServer),
    ]);
    await downloadsDir?.cleanup();
  });

  test('Should load extension into browser', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/integrationTest.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual(
      // Firefox and Chrome get some events in different order.
      expect.arrayContaining([
        reportEvent(
          'pageLoad',
          'http://localhost:1801/webpages/integrationTest.html'
        ),
        reportObject(
          'nodeAdded',
          'A',
          '',
          'A',
          'http://localhost:1801/webpages/integrationTest.html',
          'http://localhost:1801/webpages/integrationTest.html#test',
          'Link',
          {
            elementLocator: {type: 'cssSelector', element: 'body > a'},
            interactable: {visible: true, enabled: true, pointer: true},
          }
        ),
        reportObject(
          'localStorage',
          '',
          'localzapurl',
          '',
          'http://localhost:1801/webpages/integrationTest.html',
          undefined,
          'http://localhost:8080/'
        ),
        reportObject(
          'localStorage',
          '',
          'localzapenable',
          '',
          'http://localhost:1801/webpages/integrationTest.html',
          undefined,
          'true'
        ),
      ])
    );
  });

  describe('Should Report elementLocator', () => {
    test('for form in order by name > index', async () => {
      // Given
      await enableZapEvents(server, driver);
      const wd = await driver.getWebDriver();
      const pageUrl = `http://localhost:${_HTTPPORT}/webpages/locators/form.html`;
      // When
      await wd.get(pageUrl);
      await eventsProcessed();
      // Then
      expect(actualData).toEqual(
        expect.arrayContaining([
          reportObject(
            'nodeAdded',
            'FORM',
            '',
            'FORM',
            pageUrl,
            undefined,
            '',
            {
              formId: 0,
              elementLocator: {type: 'xpath', element: "//form[@name='A']"},
              interactable: {visible: true, enabled: true, pointer: false},
            }
          ),
          reportObject(
            'nodeAdded',
            'FORM',
            '',
            'FORM',
            pageUrl,
            undefined,
            '',
            {
              formId: 1,
              elementLocator: {type: 'xpath', element: '//form[2]'},
              interactable: {visible: true, enabled: true, pointer: false},
            }
          ),
        ])
      );
    });

    test('for input in order by label > default', async () => {
      // Given
      await enableZapEvents(server, driver);
      const wd = await driver.getWebDriver();
      const pageUrl = `http://localhost:${_HTTPPORT}/webpages/locators/input.html`;
      // When
      await wd.get(pageUrl);
      await eventsProcessed();
      // Then
      expect(actualData).toEqual(
        expect.arrayContaining([
          reportObject(
            'nodeAdded',
            'INPUT',
            'id',
            'INPUT',
            pageUrl,
            undefined,
            '1',
            {
              elementLocator: {
                type: 'xpath',
                element: "//input[@id=//label[text()='Label']/@for]",
              },
              interactable: {visible: true, enabled: true, pointer: false},
              tagType: 'text',
            }
          ),
        ])
      );
    });

    test('for a in order by default > xpath text > default xpath', async () => {
      // Given
      await enableZapEvents(server, driver);
      const wd = await driver.getWebDriver();
      const pageUrl = `http://localhost:${_HTTPPORT}/webpages/locators/a.html`;
      // When
      await wd.get(pageUrl);
      await eventsProcessed();
      // Then
      expect(actualData).toEqual(
        expect.arrayContaining([
          reportObject(
            'nodeAdded',
            'A',
            '',
            'A',
            pageUrl,
            `${pageUrl}#1`,
            'By text',
            {
              elementLocator: {type: 'xpath', element: "//a[text()='By text']"},
              interactable: {visible: true, enabled: true, pointer: true},
            }
          ),
        ])
      );
    });

    test('by default in order by id > className > cssSelector > xpath', async () => {
      // Given
      await enableZapEvents(server, driver);
      const wd = await driver.getWebDriver();
      const pageUrl = `http://localhost:${_HTTPPORT}/webpages/locators/default.html`;
      // When
      await wd.get(pageUrl);
      await eventsProcessed();
      // Then
      expect(actualData).toEqual(
        expect.arrayContaining([
          reportObject(
            'nodeAdded',
            'DIV',
            'by-id',
            'DIV',
            pageUrl,
            undefined,
            'By ID',
            {
              elementLocator: {type: 'id', element: 'by-id'},
              interactable: {visible: true, enabled: true, pointer: true},
            }
          ),
          reportObject(
            'nodeAdded',
            'DIV',
            '',
            'DIV',
            pageUrl,
            undefined,
            'By class',
            {
              elementLocator: {type: 'className', element: 'unique-class'},
              interactable: {visible: true, enabled: true, pointer: true},
            }
          ),
          reportObject(
            'nodeAdded',
            'DIV',
            '',
            'DIV',
            pageUrl,
            undefined,
            'By css',
            {
              elementLocator: {
                type: 'cssSelector',
                element: 'body > div > div',
              },
              interactable: {visible: true, enabled: true, pointer: true},
            }
          ),
          reportObject(
            'nodeAdded',
            'DIV',
            '',
            'DIV',
            pageUrl,
            undefined,
            'By xpath',
            {
              elementLocator: {
                type: 'xpath',
                element: '/html/body/div[4]',
              },
              interactable: {visible: true, enabled: true, pointer: true},
            }
          ),
        ])
      );
    });
  });

  test.skip('Should init script for page accessed before starting recorder', async () => {
    // Given / When
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/linkedpage3.html`);
    await driver.toggleRecording();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/linkedpage3.html'
      ),
    ]);
  });

  test('Should init script once for several opened pages', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/linkedpage1.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('click')).click();
    await wd.wait(until.urlContains('linkedpage2.html'));
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/linkedpage1.html'
      ),
      reportZestStatementScrollTo(3, 'click'),
      reportZestStatementClick(4, 'click'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should Disable Extension', async () => {
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toStrictEqual([]);
  });

  test('Should miss redirection', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/redirect/`);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
    ]);
  });

  test('Should record login URL', async () => {
    // Given / When
    await driver.toggleRecording(
      `http://localhost:${_HTTPPORT}/webpages/interactions.html`
    );
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
    ]);
  });

  test('Should record login URL even if redirection', async () => {
    // Given / When
    await driver.toggleRecording(`http://localhost:${_HTTPPORT}/redirect/`);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch('http://localhost:1801/redirect/'),
    ]);
  });

  test('Should record click', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'click'),
      reportZestStatementClick(4, 'click'),
    ]);
  });

  describe('Should record elements in shadow DOM', () => {
    const MODES = [
      ['open'],
      ['closed'],
      ['open', 'open'],
      ['closed', 'closed'],
      ['open', 'closed'],
      ['closed', 'open'],
    ];
    const CASES = [
      {name: 'before load', query: ''},
      {name: 'after load', query: '&delay=500'},
      {
        name: 'detached, added to the document later',
        query: '&detached=true',
      },
    ];

    MODES.forEach((modes) => {
      CASES.forEach(({name, query}) => {
        test(`${modes.join(' > ')} created ${name}`, async () => {
          // Given
          const shadowPath = modes.map((_, i) => `#host${i}`);
          const pageUrl = `http://localhost:${_HTTPPORT}/webpages/shadowDom.html?modes=${modes.join(',')}${query}`;
          await driver.toggleRecording();
          const wd = await driver.getWebDriver();
          await wd.get(pageUrl);
          await pageLoaded(wd);
          const host = await wd.wait(
            until.elementLocated(By.id('host0')),
            10000
          );
          // The elements in closed roots are not reachable, use the pointer.
          // The input is the top half of the (outermost) host, the button the bottom.
          await wd.wait(async () => (await host.getRect()).height >= 60, 10000);
          // When
          await wd
            .actions()
            .move({origin: host, x: 0, y: -15})
            .click()
            .sendKeys('testinput')
            .move({origin: host, x: 0, y: 15})
            .click()
            .perform();
          await eventsProcessed();
          // Then
          const scrollTo = (i: number, el: string): object =>
            reportZestStatementScrollTo(i, el, 'cssSelector', 5000, shadowPath);
          const click = (i: number, el: string): object =>
            reportZestStatementClick(i, el, 'cssSelector', 5000, shadowPath);
          expect(actualData).toEqual([
            reportZestStatementComment(),
            reportZestStatementLaunch(pageUrl),
            scrollTo(3, '#field'),
            click(4, '#field'),
            scrollTo(5, '#field'),
            reportZestStatementSendKeys(
              6,
              '#field',
              'testinput',
              'cssSelector',
              5000,
              shadowPath
            ),
            scrollTo(7, '#button'),
            click(8, '#button'),
          ]);
          expect(await wd.getTitle()).toBe('clicked:testinput');
        });
      });
    });
  });

  describe('Should record elements in declarative shadow DOM', () => {
    [
      {host: 'host0', name: 'open root'},
      {host: 'host1', name: 'closed root'},
      {host: 'host2', name: 'closed root added after load'},
    ].forEach(({host, name}) => {
      test(name, async () => {
        // Given
        const pageUrl = `http://localhost:${_HTTPPORT}/webpages/declarativeShadow.html`;
        await driver.toggleRecording();
        const wd = await driver.getWebDriver();
        await wd.get(pageUrl);
        await pageLoaded(wd);
        const hostElement = await wd.wait(
          until.elementLocated(By.id(host)),
          10000
        );
        // When
        await hostElement.click();
        await eventsProcessed();
        // Then
        expect(actualData).toEqual([
          reportZestStatementComment(),
          reportZestStatementLaunch(pageUrl),
          reportZestStatementScrollTo(3, '#button', 'cssSelector', 5000, [
            `#${host}`,
          ]),
          reportZestStatementClick(4, '#button', 'cssSelector', 5000, [
            `#${host}`,
          ]),
        ]);
        expect(await wd.getTitle()).toBe(`clicked:${host}`);
      });
    });
  });

  describe('Should record edge cases of shadow DOM', () => {
    /** Whether the page notifies of a shadow root attached to a connected host. */
    async function notifiesAttached(
      wd: WebDriver,
      startTracking: boolean
    ): Promise<unknown> {
      return wd.executeScript(
        `
        let seen = false;
        document.addEventListener('zap-shadow-attached', () => { seen = true; });
        if (arguments[0]) {
          document.dispatchEvent(new CustomEvent('zap-shadow-tracking-start'));
        }
        const host = document.createElement('div');
        document.body.appendChild(host);
        host.attachShadow({mode: 'closed'});
        return seen;
      `,
        startTracking
      );
    }

    test('notifies of the shadow roots attached in the page', async () => {
      // Given
      const wd = await driver.getWebDriver();
      await wd.get(
        `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html`
      );
      await pageLoaded(wd);
      // When
      const notified = await notifiesAttached(wd, true);
      // Then
      expect(notified).toBe(true);
    });

    test('does not notify of the shadow roots attached when not recording', async () => {
      // Given
      const wd = await driver.getWebDriver();
      await wd.get(
        `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html`
      );
      await pageLoaded(wd);
      // When
      const notified = await notifiesAttached(wd, false);
      // Then
      expect(notified).toBe(false);
    });

    ['srcdoc', 'blank'].forEach((frameId) => {
      test(`notifies of the shadow roots attached in ${frameId} frame`, async () => {
        // Given
        const wd = await driver.getWebDriver();
        await wd.get(
          `http://localhost:${_HTTPPORT}/webpages/shadowDomFrames.html`
        );
        await pageLoaded(wd);
        await wd.switchTo().frame(wd.findElement(By.id(frameId)));
        // When
        const notified = await notifiesAttached(wd, true);
        // Then
        expect(notified).toBe(true);
      });
    });

    test('notifies of the shadow roots attached in a blank frame added while recording', async () => {
      // Given
      await driver.toggleRecording();
      const wd = await driver.getWebDriver();
      await wd.get(
        `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html`
      );
      await pageLoaded(wd);
      await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')), 10000);
      await wd.executeScript(`
        const frame = document.createElement('iframe');
        frame.id = 'added';
        document.body.appendChild(frame);
      `);
      await eventsProcessed();
      await wd.switchTo().frame(wd.findElement(By.id('added')));
      // When: started only by the recorder
      const notified = await notifiesAttached(wd, false);
      // Then
      expect(notified).toBe(true);
    });

    test('records elements in a closed root in a frame', async () => {
      // Given
      const pageUrl = `http://localhost:${_HTTPPORT}/webpages/shadowDomInFrame.html`;
      await driver.toggleRecording();
      const wd = await driver.getWebDriver();
      await wd.get(pageUrl);
      await pageLoaded(wd);
      await wd.switchTo().frame(wd.findElement(By.id('frame')));
      const host = await wd.wait(until.elementLocated(By.id('host0')), 10000);
      await wd.wait(async () => (await host.getRect()).height >= 60, 10000);
      // When
      await wd
        .actions()
        .move({origin: host, x: 0, y: -15})
        .click()
        .sendKeys('testinput')
        .move({origin: host, x: 0, y: 15})
        .click()
        .perform();
      await eventsProcessed();
      // Then
      const shadowPath = ['#host0'];
      const scrollTo = (i: number, el: string): object =>
        reportZestStatementScrollTo(i, el, 'cssSelector', 5000, shadowPath);
      const click = (i: number, el: string): object =>
        reportZestStatementClick(i, el, 'cssSelector', 5000, shadowPath);
      expect(actualData).toEqual([
        reportZestStatementComment(),
        reportZestStatementLaunch(pageUrl),
        reportZestStatementSwitchToFrame(3, 0, ''),
        scrollTo(4, '#field'),
        click(5, '#field'),
        scrollTo(6, '#field'),
        reportZestStatementSendKeys(
          7,
          '#field',
          'testinput',
          'cssSelector',
          5000,
          shadowPath
        ),
        scrollTo(8, '#button'),
        click(9, '#button'),
      ]);
      // The title of the frame's document, not of the top one.
      expect(await wd.executeScript('return document.title')).toBe(
        'clicked:testinput'
      );
    });

    ['open', 'closed'].forEach((mode) => {
      test(`keys typed in ${mode} root attached later are recorded`, async () => {
        // Given
        const pageUrl = `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html?case=late&mode=${mode}`;
        await driver.toggleRecording();
        const wd = await driver.getWebDriver();
        await wd.get(pageUrl);
        await pageLoaded(wd);
        await wd.wait(async () => (await wd.getTitle()) === 'attached', 10000);
        // When: reached with the keyboard, no click to find the root
        await wd.actions().sendKeys(Key.TAB, 'testinput', Key.TAB).perform();
        await eventsProcessed();
        // Then
        expect(actualData).toEqual([
          reportZestStatementComment(),
          reportZestStatementLaunch(pageUrl),
          reportZestStatementScrollTo(3, '#field', 'cssSelector', 5000, [
            '#host0',
          ]),
          reportZestStatementSendKeys(
            4,
            '#field',
            'testinput',
            'cssSelector',
            5000,
            ['#host0']
          ),
        ]);
      });
    });

    test('selects only the top level elements of a shadow root with :not(* > *)', async () => {
      // Given
      const wd = await driver.getWebDriver();
      await wd.get(
        `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html`
      );
      await pageLoaded(wd);
      // When
      const result = await wd.executeScript(`
        const root = document.createElement('div').attachShadow({mode: 'open'});
        root.innerHTML = '<div><div></div></div><p><span></span></p>';
        const tops = Array.from(root.querySelectorAll(':not(* > *)'));
        return tops.length === root.children.length
          && tops.every((el, i) => el === root.children[i]);
      `);
      // Then
      expect(result).toBe(true);
    });

    ['open', 'closed'].forEach((mode) => {
      test(`click on slotted content in ${mode} root is recorded once`, async () => {
        // Given
        const pageUrl = `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html?case=slotted&mode=${mode}`;
        await driver.toggleRecording();
        const wd = await driver.getWebDriver();
        await wd.get(pageUrl);
        await pageLoaded(wd);
        // When
        await wd.findElement(By.id('light')).click();
        await eventsProcessed();
        // Then
        expect(actualData).toEqual([
          reportZestStatementComment(),
          reportZestStatementLaunch(pageUrl),
          reportZestStatementScrollTo(3, 'light'),
          reportZestStatementClick(4, 'light'),
        ]);
        expect(await wd.getTitle()).toBe('clicked');
      });

      test(`click on host with ${mode} root is recorded`, async () => {
        // Given
        const pageUrl = `http://localhost:${_HTTPPORT}/webpages/shadowDomEdgeCases.html?case=host&mode=${mode}`;
        await driver.toggleRecording();
        const wd = await driver.getWebDriver();
        await wd.get(pageUrl);
        await pageLoaded(wd);
        // When
        // The centre of the host is not covered by the content of the root.
        await wd.findElement(By.id('host0')).click();
        await eventsProcessed();
        // Then
        expect(actualData).toEqual([
          reportZestStatementComment(),
          reportZestStatementLaunch(pageUrl),
          reportZestStatementScrollTo(3, 'host0'),
          reportZestStatementClick(4, 'host0'),
        ]);
        expect(await wd.getTitle()).toBe('host-clicked');
      });
    });
  });

  test('Should record click that does not bubble', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('click-no-bubble')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'click-no-bubble'),
      reportZestStatementClick(4, 'click-no-bubble'),
    ]);
  });

  test('Should record click with start URL delay', async () => {
    // Given / When
    await driver.toggleRecording(
      `http://localhost:${_HTTPPORT}/webpages/interactions.html?delay=5000`
    );
    const wd = await driver.getWebDriver();
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')), 12000);
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html?delay=5000'
      ),
      reportZestStatementScrollTo(3, 'click', 'id', 10000),
      reportZestStatementClick(4, 'click', 'id', 10000),
    ]);
  });

  test('Should record send keys', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-1'),
      reportZestStatementSendKeys(4, 'input-1', 'testinput'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should record send keys waiting enough', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('click')).click();
    await eventsProcessed(5000);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'click'),
      reportZestStatementClick(4, 'click'),
      reportZestStatementScrollTo(5, 'input-1', 'id', 10000),
      reportZestStatementSendKeys(6, 'input-1', 'testinput', 'id', 10000),
      reportZestStatementScrollTo(7, 'click'),
      reportZestStatementClick(8, 'click'),
    ]);
  });

  test('Should record appending existing input text', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-3-filled')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-3-filled'),
      reportZestStatementClear(4, 'input-3-filled'),
      reportZestStatementSendKeys(
        5,
        'input-3-filled',
        'Existing texttestinput'
      ),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should record inserting before existing input text', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    const inputElement = await wd.findElement(By.id('input-3-filled'));
    await focus(wd, inputElement);
    await inputElement.sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-3-filled'),
      reportZestStatementClear(4, 'input-3-filled'),
      reportZestStatementSendKeys(
        5,
        'input-3-filled',
        'testinputExisting text'
      ),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should record appending existing input textarea', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('textarea-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'textarea-1'),
      reportZestStatementClear(4, 'textarea-1'),
      reportZestStatementSendKeys(5, 'textarea-1', 'Existing texttestinput'),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should record inserting before existing input textarea', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    const inputElement = await wd.findElement(By.id('textarea-1'));
    await focus(wd, inputElement);
    await inputElement.sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'textarea-1'),
      reportZestStatementClear(4, 'textarea-1'),
      reportZestStatementSendKeys(5, 'textarea-1', 'testinputExisting text'),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should record clear before send keys for input with existing value', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-3-filled')).sendKeys('new');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-3-filled'),
      reportZestStatementClear(4, 'input-3-filled'),
      reportZestStatementSendKeys(5, 'input-3-filled', 'Existing textnew'),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should not record clear for empty input', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-1'),
      reportZestStatementSendKeys(4, 'input-1', 'testinput'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should record clear before send keys for dynamically set input value', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/dynamic-fill.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('fill-button')).click();
    const inputElement = await wd.findElement(By.id('dynamic-input'));
    await inputElement.click();
    await inputElement.sendKeys(Key.END, ' + new text');
    await wd.findElement(By.id('submit')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/dynamic-fill.html`
      ),
      reportZestStatementScrollTo(3, 'fill-button'),
      reportZestStatementClick(4, 'fill-button'),
      reportZestStatementScrollTo(5, 'dynamic-input'),
      reportZestStatementClick(6, 'dynamic-input'),
      reportZestStatementScrollTo(7, 'dynamic-input'),
      reportZestStatementClear(8, 'dynamic-input'),
      reportZestStatementSendKeys(
        9,
        'dynamic-input',
        'filled by button + new text'
      ),
      reportZestStatementScrollTo(10, 'submit'),
      reportZestStatementClick(11, 'submit'),
    ]);
  });

  test('Should record input set by script without native change event', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/scripted-mask.html`);
    await pageLoaded(wd);
    await wd.findElement(By.id('masked-input')).sendKeys('12345');
    await wd.findElement(By.id('submit')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/scripted-mask.html`
      ),
      reportZestStatementScrollTo(3, 'masked-input'),
      reportZestStatementSendKeys(4, 'masked-input', '12345'),
      reportZestStatementScrollTo(5, 'submit'),
      reportZestStatementClick(6, 'submit'),
    ]);
  });

  test('Should not record value set by script without user edit', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/scripted-update.html`);
    await pageLoaded(wd);
    const input = await wd.findElement(By.id('auto-input'));
    await input.click();
    await wd.wait(
      async () => (await input.getAttribute('value')) === 'set by script',
      5000
    );
    await input.sendKeys(Key.TAB);
    await wd.findElement(By.id('submit')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/scripted-update.html`
      ),
      reportZestStatementScrollTo(3, 'auto-input'),
      reportZestStatementClick(4, 'auto-input'),
      reportZestStatementScrollTo(5, 'submit'),
      reportZestStatementClick(6, 'submit'),
    ]);
  });

  test('Should record final value after script handled deletion', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/scripted-update.html`);
    await pageLoaded(wd);
    await wd
      .findElement(By.id('masked-input'))
      .sendKeys('123', Key.BACK_SPACE, '4');
    await wd.findElement(By.id('submit')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/scripted-update.html`
      ),
      reportZestStatementScrollTo(3, 'masked-input'),
      reportZestStatementSendKeys(4, 'masked-input', '124'),
      reportZestStatementScrollTo(5, 'submit'),
      reportZestStatementClick(6, 'submit'),
    ]);
  });

  test('Should not record scripted input when only focus moves', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/scripted-update.html`);
    await pageLoaded(wd);
    const input = await wd.findElement(By.id('masked-input'));
    await input.click();
    await input.sendKeys(Key.TAB);
    await wd.findElement(By.id('submit')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/scripted-update.html`
      ),
      reportZestStatementScrollTo(3, 'masked-input'),
      reportZestStatementClick(4, 'masked-input'),
      reportZestStatementScrollTo(5, 'submit'),
      reportZestStatementClick(6, 'submit'),
    ]);
  });

  test('Should not record clear on automatically reset input', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/chat.html`);
    await wd.findElement(By.id('chat-input')).sendKeys('hello');
    await wd.findElement(By.id('chat-send')).click();
    await wd.findElement(By.id('chat-input')).sendKeys('world');
    await wd.findElement(By.id('chat-send')).click();
    await wd.findElement(By.id('chat-input')).sendKeys('bye');
    await wd.findElement(By.id('chat-send')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch('http://localhost:1801/webpages/chat.html'),
      reportZestStatementScrollTo(3, 'chat-input'),
      reportZestStatementSendKeys(4, 'chat-input', 'hello'),
      reportZestStatementScrollTo(5, 'chat-send'),
      reportZestStatementClick(6, 'chat-send'),
      reportZestStatementScrollTo(7, 'chat-input'),
      reportZestStatementSendKeys(8, 'chat-input', 'world'),
      reportZestStatementScrollTo(9, 'chat-send'),
      reportZestStatementClick(10, 'chat-send'),
      reportZestStatementScrollTo(11, 'chat-input'),
      reportZestStatementSendKeys(12, 'chat-input', 'bye'),
      reportZestStatementScrollTo(13, 'chat-send'),
      reportZestStatementClick(14, 'chat-send'),
    ]);
  });

  test('Should record option select', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('cars')).sendKeys('audi');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'cars'),
      reportZestStatementSendKeys(4, 'cars', 'Audi'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should record long select with option near the bottom', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('longlist')).sendKeys('Spinach');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'longlist'),
      reportZestStatementSendKeys(4, 'longlist', 'Spinach'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should record return key', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    const input1 = await wd.findElement(By.id('input-1'));
    await input1.sendKeys('testinput');
    await input1.sendKeys(Key.ENTER);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-1'),
      reportZestStatementSendKeys(4, 'input-1', 'testinput'),
      reportZestStatementScrollTo(5, 'input-1'),
      reportZestStatementSubmit(6, 'input-1'),
    ]);
  });

  test('Should stop recording', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    // When
    await driver.toggleRecording();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toStrictEqual([]);
  });

  test('Should download the script', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('recordedScript');
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('click')).click();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    // When
    await eventsProcessed();
    // Then
    expect(downloadScriptName(downloadsDir.path)).toBe('recordedScript.zst');
  });

  test('Should download script with default statement delay option', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('recordedScript');
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('click')).click();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    // When
    await eventsProcessed();
    // Then
    expect(JSON.parse(readDownloadedScript(downloadsDir.path)).options).toEqual(
      {statementDelay: String(DEFAULT_STATEMENT_DELAY)}
    );
  });

  test('Should download script with no options when statement delay is 0', async () => {
    // Given
    await driver.setStatementDelay(0);
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('recordedScript');
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('click')).click();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    // When
    await eventsProcessed();
    // Then
    expect(
      JSON.parse(readDownloadedScript(downloadsDir.path)).options
    ).toBeUndefined();
  });

  test('Should download script with custom statement delay option', async () => {
    // Given
    await driver.setStatementDelay(5000);
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('recordedScript');
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('click')).click();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    // When
    await eventsProcessed();
    // Then
    expect(JSON.parse(readDownloadedScript(downloadsDir.path)).options).toEqual(
      {statementDelay: '5000'}
    );
  });

  test('Should preserve recorded statements after period of inactivity', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('inactivity');
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await eventsProcessed();

    // When
    await wd.findElement(By.id('input-1')).sendKeys('inactivity');
    // Inactivity…
    await eventsProcessed(35000);
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    await eventsProcessed();

    // Then
    const script = JSON.parse(readDownloadedScript(downloadsDir.path));
    const types: string[] = script.statements.map(
      (s: {elementType: string}) => s.elementType
    );
    expect(types).toEqual([
      'ZestComment',
      'ZestClientLaunch',
      'ZestClientElementScrollTo',
      'ZestClientElementSendKeys',
      'ZestClientElementScrollTo',
      'ZestClientElementClick',
      'ZestClientWindowClose',
    ]);
  }, 60000);

  test('Should send window handle close script when enabled', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    // When
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('record-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-1'),
      reportZestStatementSendKeys(4, 'input-1', 'testinput'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
      reportZestStatementClose(7),
    ]);
  });

  test('Should send window handle close script when directly pressed save script', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('input-1')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    // When
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('save-script')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementScrollTo(3, 'input-1'),
      reportZestStatementSendKeys(4, 'input-1', 'testinput'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
      reportZestStatementClose(7),
    ]);
  });

  test('Should configure downloaded script name', async () => {
    // Given
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    await wd.get(await driver.getPopupURL());
    await wd.findElement(By.id('script-name-input')).sendKeys('test-name');
    await wd.findElement(By.id('save-script')).click();
    // When
    await eventsProcessed();
    // Then
    expect(downloadScriptName(downloadsDir.path)).toBe('test-name.zst');
  });

  test('Should record frame switches', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.switchTo().frame('frame1');
    wd.findElement(By.id('test-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementSwitchToFrame(3, 0, ''),
      reportZestStatementScrollTo(4, 'test-btn'),
      reportZestStatementClick(5, 'test-btn'),
    ]);
  });

  test('Should record frame submitted elements', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/frameset.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.switchTo().frame(0);
    await wd.findElement(By.id('btn')).click();
    const inputA = await wd.findElement(By.xpath('/html/body/div[2]/input'));
    await inputA.sendKeys('value');
    await inputA.sendKeys(Key.ENTER);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch('http://localhost:1801/webpages/frameset.html'),
      reportZestStatementSwitchToFrame(3, 0, ''),
      reportZestStatementScrollTo(4, 'btn'),
      reportZestStatementClick(5, 'btn'),
      reportZestStatementScrollTo(6, 'body > div > input', 'cssSelector'),
      reportZestStatementSendKeys(
        7,
        'body > div > input',
        'value',
        'cssSelector'
      ),
      reportZestStatementScrollTo(8, 'body > div > input', 'cssSelector'),
      reportZestStatementSubmit(9, 'body > div > input', 'cssSelector'),
    ]);
  });

  test('Should record frame interactions on delayed loaded frame', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/framesetDelay.html`);
    await wd.wait(until.ableToSwitchToFrame(0));
    await wd.wait(until.elementLocated(By.id('btn'))).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/framesetDelay.html'
      ),
      reportZestStatementSwitchToFrame(3, 0, ''),
      reportZestStatementScrollTo(4, 'btn'),
      reportZestStatementClick(5, 'btn'),
    ]);
  });

  test('Should record frame interactions on replaced frame', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/framesetReplace.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.wait(until.ableToSwitchToFrame(0));
    await wd.wait(until.elementLocated(By.id('btn'))).click();
    await wd.wait(until.elementLocated(By.id('click'))).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/framesetReplace.html'
      ),
      reportZestStatementSwitchToFrame(3, 0, ''),
      reportZestStatementScrollTo(4, 'btn'),
      reportZestStatementClick(5, 'btn'),
      reportZestStatementScrollTo(6, 'click'),
      reportZestStatementClick(7, 'click'),
    ]);
  });

  test('Should record interactions in same-origin frame after cross-origin frame', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/crossOriginFrame.html`
    );
    await wd.wait(until.ableToSwitchToFrame(1));
    wd.findElement(By.id('test-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/crossOriginFrame.html`
      ),
      reportZestStatementSwitchToFrame(3, 1, ''),
      reportZestStatementScrollTo(4, 'test-btn'),
      reportZestStatementClick(5, 'test-btn'),
    ]);
  });

  test('Should record interactions in same-origin frame added after timeout with cross-origin frame', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/crossOriginFrameDelay.html`
    );
    await wd.wait(until.ableToSwitchToFrame(1));
    wd.findElement(By.id('test-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/crossOriginFrameDelay.html`
      ),
      reportZestStatementSwitchToFrame(3, 1, ''),
      reportZestStatementScrollTo(4, 'test-btn'),
      reportZestStatementClick(5, 'test-btn'),
    ]);
  });

  test('Should record interactions in same-origin no-src frame added after timeout with cross-origin frame', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/crossOriginNoSrcFrameDelay.html`
    );
    await wd.wait(until.ableToSwitchToFrame(1));
    wd.findElement(By.id('test-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        `http://localhost:${_HTTPPORT}/webpages/crossOriginNoSrcFrameDelay.html`
      ),
      reportZestStatementSwitchToFrame(3, 1, ''),
      reportZestStatementScrollTo(4, 'test-btn'),
      reportZestStatementClick(5, 'test-btn'),
    ]);
  });

  test('Should not record interactions on floating container', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await wd.findElement(By.id('ZapfloatingDiv')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/interactions.html'
      ),
      reportZestStatementClose(3),
    ]);
  });

  test('Should not record interactions on hidden element', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/hiddenElement.html`);
    await eventsProcessed();
    await wd.findElement(By.id('visibleButton')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/hiddenElement.html'
      ),
      reportZestStatementScrollTo(3, 'visibleButton'),
      reportZestStatementClick(4, 'visibleButton'),
      reportZestStatementScrollTo(5, 'visibleCheckBox'),
      reportZestStatementSendKeys(6, 'visibleCheckBox', 'on', 'id'),
    ]);
  });

  test('Should not record click before submit', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/submitClick.html`);
    const input = await wd.findElement(By.id('input'));
    await input.sendKeys('value');
    await input.sendKeys(Key.ENTER);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/submitClick.html'
      ),
      reportZestStatementScrollTo(3, 'input'),
      reportZestStatementSendKeys(4, 'input', 'value'),
      reportZestStatementScrollTo(5, 'input'),
      reportZestStatementSubmit(6, 'input'),
    ]);
  });

  test('Should record click re-fired by site', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/clickHijack.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('hijacked')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/clickHijack.html'
      ),
      reportZestStatementScrollTo(3, 'hijacked'),
      reportZestStatementClick(4, 'hijacked'),
    ]);
  });

  test('Should record both clicks when site adds extra click without suppressing real one', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/clickHijack.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('extra-click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/clickHijack.html'
      ),
      reportZestStatementScrollTo(3, 'extra-click'),
      reportZestStatementClick(4, 'extra-click'),
    ]);
  });

  test('Should record two clicks when user clicks same button twice', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/clickHijack.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    const btn = await wd.findElement(By.id('normal'));
    await btn.click();
    await btn.click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/clickHijack.html'
      ),
      reportZestStatementScrollTo(3, 'normal'),
      reportZestStatementClick(4, 'normal'),
      reportZestStatementScrollTo(5, 'normal'),
      reportZestStatementClick(6, 'normal'),
    ]);
  });

  test('Should not record programmatic click without user interaction', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/clickHijack.html`);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    // Fire a click with no preceding mousedown — purely programmatic
    await wd.executeScript(() => {
      (document.getElementById('programmatic') as HTMLButtonElement).click();
    });
    await eventsProcessed();
    // Then — no click recorded: detail=0 with no recent mousedown on this target
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/clickHijack.html'
      ),
    ]);
  });

  test('Should record set localStorage', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/localStorage.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'localStorage',
        '',
        'test',
        '',
        'http://localhost:1801/webpages/localStorage.html',
        undefined,
        'localData'
      )
    );
  });

  test('Should record set sessionStorage', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/sessionStorage.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'sessionStorage',
        '',
        'test',
        '',
        'http://localhost:1801/webpages/sessionStorage.html',
        undefined,
        'sessionData'
      )
    );
  });

  test('Should record set localStorage with page open', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/localStorageDelay.html`
    );
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'localStorage',
        '',
        'test',
        '',
        'http://localhost:1801/webpages/localStorageDelay.html',
        undefined,
        'localData'
      )
    );
  });

  test('Should record set sessionStorage with page open', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/sessionStorageDelay.html`
    );
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'sessionStorage',
        '',
        'test',
        '',
        'http://localhost:1801/webpages/sessionStorageDelay.html',
        undefined,
        'sessionData'
      )
    );
  });

  test('Should record dup added link once', async () => {
    // Given
    await enableZapEvents(server, driver);
    server.setRecordZapEvents(false);
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/integrationTest.html`);
    await pageLoaded(wd);
    // Wait for extension to finish initializing and report initial page events
    await wd.wait(() => actualData.length >= 2, 5000);
    // When
    await wd.executeScript(() => {
      const addLink = (): void => {
        const aTag = document.createElement('a');
        aTag.innerHTML = 'Test link';
        aTag.href = 'https://www.example.com';
        aTag.title = 'Test link';
        document.body.appendChild(aTag);
      };
      addLink();
      addLink();
    });
    await wd.wait(until.elementLocated(By.xpath('//a[3]')));
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportEvent(
        'pageLoad',
        'http://localhost:1801/webpages/integrationTest.html'
      ),
      reportObject(
        'nodeAdded',
        'A',
        '',
        'A',
        'http://localhost:1801/webpages/integrationTest.html',
        'http://localhost:1801/webpages/integrationTest.html#test',
        'Link',
        {
          elementLocator: {type: 'cssSelector', element: 'body > a'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
      reportEvent(
        'domMutation',
        'http://localhost:1801/webpages/integrationTest.html'
      ),
      reportObject(
        'nodeAdded',
        'A',
        '',
        'A',
        'http://localhost:1801/webpages/integrationTest.html',
        'https://www.example.com/',
        'Test link',
        {
          elementLocator: {type: 'xpath', element: '/html/body/a[2]'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
    ]);
  });

  test('Should report pointer elements', async () => {
    // Given
    await enableZapEvents(server, driver);
    server.setRecordZapEvents(false);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/pointerelements.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportEvent(
        'pageLoad',
        'http://localhost:1801/webpages/pointerelements.html'
      ),
      reportObject(
        'nodeAdded',
        'IMG',
        'img1',
        'IMG',
        'http://localhost:1801/webpages/pointerelements.html',
        undefined,
        '',
        {
          elementLocator: {type: 'id', element: 'img1'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
      reportObject(
        'nodeAdded',
        'DIV',
        'div1',
        'DIV',
        'http://localhost:1801/webpages/pointerelements.html',
        undefined,
        'Page 1',
        {
          elementLocator: {type: 'id', element: 'div1'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
      reportObject(
        'nodeAdded',
        'DIV',
        'div2',
        'DIV',
        'http://localhost:1801/webpages/pointerelements.html',
        undefined,
        'Page 2',
        {
          elementLocator: {type: 'id', element: 'div2'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
    ]);
  });

  test('Should not report pointer elements with interactable tag ancestor', async () => {
    // Given
    await enableZapEvents(server, driver);
    server.setRecordZapEvents(false);
    const wd = await driver.getWebDriver();
    const url = `http://localhost:${_HTTPPORT}/webpages/pointerelementsparent.html`;
    // When
    await wd.get(url);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportEvent('pageLoad', url),
      reportObject('nodeAdded', 'A', '', 'A', url, `${url}#`, 'link child', {
        elementLocator: {type: 'cssSelector', element: 'body > a'},
        interactable: {visible: true, enabled: true, pointer: true},
      }),
      reportObject(
        'nodeAdded',
        'BUTTON',
        'btn-deep',
        'BUTTON',
        url,
        undefined,
        'deep',
        {
          elementLocator: {type: 'id', element: 'btn-deep'},
          interactable: {visible: true, enabled: true, pointer: false},
        }
      ),
      reportObject(
        'nodeAdded',
        'BUTTON',
        'btn-outer',
        'BUTTON',
        url,
        undefined,
        'beyond',
        {
          elementLocator: {type: 'id', element: 'btn-outer'},
          interactable: {visible: true, enabled: true, pointer: false},
        }
      ),
      reportObject(
        'nodeAdded',
        'DIV',
        'div1',
        'DIV',
        url,
        undefined,
        'Standalone',
        {
          elementLocator: {type: 'id', element: 'div1'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
      reportObject(
        'nodeAdded',
        'SPAN',
        'span-beyond-limit',
        'SPAN',
        url,
        undefined,
        'beyond',
        {
          elementLocator: {type: 'id', element: 'span-beyond-limit'},
          interactable: {visible: true, enabled: true, pointer: true},
        }
      ),
    ]);
  });

  test('Should report textarea', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'nodeAdded',
        'TEXTAREA',
        'textarea-1',
        'TEXTAREA',
        `http://localhost:${_HTTPPORT}/webpages/interactions.html`,
        undefined,
        'Existing text',
        {
          elementLocator: {type: 'id', element: 'textarea-1'},
          interactable: {visible: true, enabled: true, pointer: false},
        }
      )
    );
  });

  test('Should report select', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    // When
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/interactions.html`);
    await eventsProcessed();
    // Then
    expect(actualData).toContainEqual(
      reportObject(
        'nodeAdded',
        'SELECT',
        'cars',
        'SELECT',
        `http://localhost:${_HTTPPORT}/webpages/interactions.html`,
        undefined,
        'volvo',
        {
          elementLocator: {type: 'id', element: 'cars'},
          interactable: {visible: true, enabled: true, pointer: false},
        }
      )
    );
    expect(actualData).toContainEqual(
      reportObject(
        'nodeAdded',
        'SELECT',
        'longlist',
        'SELECT',
        `http://localhost:${_HTTPPORT}/webpages/interactions.html`,
        undefined,
        'v01',
        {
          elementLocator: {type: 'id', element: 'longlist'},
          interactable: {visible: true, enabled: true, pointer: false},
        }
      )
    );
  });

  test('Should use className for input with stable unique class', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/stableClassInput.html`
    );
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.css('.stable-class')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/stableClassInput.html'
      ),
      reportZestStatementScrollTo(3, 'stable-class', 'className'),
      reportZestStatementSendKeys(4, 'stable-class', 'testinput', 'className'),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should use cssSelector when static input class changes on typing', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/dynamicClassStatic.html`
    );
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.css('.input-empty')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/dynamicClassStatic.html'
      ),
      reportZestStatementScrollTo(3, 'body > input', 'cssSelector'),
      reportZestStatementSendKeys(
        4,
        'body > input',
        'testinput',
        'cssSelector'
      ),
      reportZestStatementScrollTo(5, 'click'),
      reportZestStatementClick(6, 'click'),
    ]);
  });

  test('Should use cssSelector when dynamically added input class changes on typing', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/dynamicClassDynamic.html`
    );
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('add-input')).click();
    await wd.wait(until.elementLocated(By.css('input')));
    await wd.findElement(By.css('input')).sendKeys('testinput');
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/dynamicClassDynamic.html'
      ),
      reportZestStatementScrollTo(3, 'add-input'),
      reportZestStatementClick(4, 'add-input'),
      reportZestStatementScrollTo(5, 'body > input', 'cssSelector'),
      reportZestStatementSendKeys(
        6,
        'body > input',
        'testinput',
        'cssSelector'
      ),
      reportZestStatementScrollTo(7, 'click'),
      reportZestStatementClick(8, 'click'),
    ]);
  });

  test('Should use cssSelector when dynamically added input has a pre-filled value', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(
      `http://localhost:${_HTTPPORT}/webpages/dynamicClassPrefilled.html`
    );
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('add-input')).click();
    await wd.wait(until.elementLocated(By.css('input')));
    await wd.findElement(By.css('input')).click();
    await wd.findElement(By.id('click')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch(
        'http://localhost:1801/webpages/dynamicClassPrefilled.html'
      ),
      reportZestStatementScrollTo(3, 'add-input'),
      reportZestStatementClick(4, 'add-input'),
      reportZestStatementScrollTo(5, 'body > input', 'cssSelector'),
      reportZestStatementClick(6, 'body > input', 'cssSelector'),
      reportZestStatementScrollTo(7, 'click'),
      reportZestStatementClick(8, 'click'),
    ]);
  });

  test('Should ignore ZAP div', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/divtest.html`);
    await pageLoaded(wd);
    await wd.wait(until.elementLocated(By.id('ZapfloatingDiv')));
    await wd.findElement(By.id('btn')).click();
    await eventsProcessed();
    await wd.findElement(By.xpath('/html/body/div[3]/button')).click();
    await eventsProcessed();
    await wd.findElement(By.xpath('/html/body/div[3]/span[1]')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch('http://localhost:1801/webpages/divtest.html'),
      reportZestStatementScrollTo(3, 'btn'),
      reportZestStatementClick(4, 'btn'),
      reportZestStatementScrollTo(
        5,
        '/html/body/div[2]/button',
        'xpath',
        10000
      ),
      reportZestStatementClick(6, '/html/body/div[2]/button', 'xpath', 10000),
      reportZestStatementScrollTo(
        7,
        '/html/body/div[2]/span[1]',
        'xpath',
        10000
      ),
      reportZestStatementClick(8, '/html/body/div[2]/span[1]', 'xpath', 10000),
    ]);
  });

  test('Should insert ZAP div after frameset', async () => {
    // Given / When
    await driver.toggleRecording();
    const wd = await driver.getWebDriver();
    await wd.get(`http://localhost:${_HTTPPORT}/webpages/frameset.html`);
    await pageLoaded(wd);
    await wd.findElement(By.xpath('/html/div/button')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual([
      reportZestStatementComment(),
      reportZestStatementLaunch('http://localhost:1801/webpages/frameset.html'),
      reportZestStatementClose(3),
    ]);
  });

  testif(browserName === BROWSERNAME.FIREFOX)(
    'Should open help from popup',
    async () => {
      // Given / When
      const wd = await driver.getWebDriver();
      await wd.get(await driver.getPopupURL());
      await wd.findElement(By.id('help-btn')).click();
      await eventsProcessed();
      await wd.switchTo().window((await wd.getAllWindowHandles())[0]);
      // Then
      expect(await wd.getPageSource()).toContain('Summary');
    }
  );

  test('Should report non interactable for disabled/hidden elements', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    const url = `http://localhost:${_HTTPPORT}/webpages/interactableTest.html`;
    // When
    await wd.get(url);
    await eventsProcessed();
    // Then
    expect(actualData).toEqual(
      expect.arrayContaining([
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-aria-disabled',
          'BUTTON',
          url,
          undefined,
          'aria disabled',
          {
            elementLocator: {type: 'id', element: 'btn-aria-disabled'},
            interactable: {visible: true, enabled: false, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'INPUT',
          'input-disabled',
          'INPUT',
          url,
          undefined,
          '',
          {
            elementLocator: {type: 'id', element: 'input-disabled'},
            interactable: {visible: true, enabled: false, pointer: false},
            tagType: 'text',
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-aria-hidden',
          'BUTTON',
          url,
          undefined,
          'aria hidden',
          {
            elementLocator: {type: 'id', element: 'btn-aria-hidden'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-css-display',
          'BUTTON',
          url,
          undefined,
          'css display',
          {
            elementLocator: {type: 'id', element: 'btn-css-display'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-css-opacity',
          'BUTTON',
          url,
          undefined,
          'css opacity',
          {
            elementLocator: {type: 'id', element: 'btn-css-opacity'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-css-visibility',
          'BUTTON',
          url,
          undefined,
          'css visibility',
          {
            elementLocator: {type: 'id', element: 'btn-css-visibility'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-css-offset',
          'BUTTON',
          url,
          undefined,
          'css offset',
          {
            elementLocator: {type: 'id', element: 'btn-css-offset'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-css-transition',
          'BUTTON',
          url,
          undefined,
          'css transition',
          {
            elementLocator: {type: 'id', element: 'btn-css-transition'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-pointer',
          'BUTTON',
          url,
          undefined,
          'pointer style',
          {
            elementLocator: {type: 'id', element: 'btn-pointer'},
            interactable: {visible: true, enabled: false, pointer: true},
          }
        ),
        reportObject(
          'nodeAdded',
          'BUTTON',
          'btn-in-transition-parent',
          'BUTTON',
          url,
          undefined,
          'child of transition',
          {
            elementLocator: {type: 'id', element: 'btn-in-transition-parent'},
            interactable: {visible: false, enabled: true, pointer: false},
          }
        ),
      ])
    );
  });

  test('Should send nodeChanged when elements become interactable', async () => {
    // Given
    await enableZapEvents(server, driver);
    const wd = await driver.getWebDriver();
    const url = `http://localhost:${_HTTPPORT}/webpages/interactableTest.html`;
    await wd.get(url);
    await eventsProcessed();
    actualData.length = 0;
    // When
    await wd.findElement(By.id('enable-btn')).click();
    await eventsProcessed();
    // Then
    expect(actualData).toEqual(
      expect.arrayContaining([
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-aria-disabled',
          'BUTTON',
          url,
          undefined,
          'aria disabled',
          {
            elementLocator: {type: 'id', element: 'btn-aria-disabled'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'INPUT',
          'input-disabled',
          'INPUT',
          url,
          undefined,
          '',
          {
            elementLocator: {type: 'id', element: 'input-disabled'},
            interactable: {visible: true, enabled: true, pointer: false},
            tagType: 'text',
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-aria-hidden',
          'BUTTON',
          url,
          undefined,
          'aria hidden',
          {
            elementLocator: {type: 'id', element: 'btn-aria-hidden'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-css-display',
          'BUTTON',
          url,
          undefined,
          'css display',
          {
            elementLocator: {type: 'id', element: 'btn-css-display'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-css-opacity',
          'BUTTON',
          url,
          undefined,
          'css opacity',
          {
            elementLocator: {type: 'id', element: 'btn-css-opacity'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-css-visibility',
          'BUTTON',
          url,
          undefined,
          'css visibility',
          {
            elementLocator: {type: 'id', element: 'btn-css-visibility'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-css-offset',
          'BUTTON',
          url,
          undefined,
          'css offset',
          {
            elementLocator: {type: 'id', element: 'btn-css-offset'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-css-transition',
          'BUTTON',
          url,
          undefined,
          'css transition',
          {
            elementLocator: {type: 'id', element: 'btn-css-transition'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-pointer',
          'BUTTON',
          url,
          undefined,
          'pointer style',
          {
            elementLocator: {type: 'id', element: 'btn-pointer'},
            interactable: {visible: true, enabled: true, pointer: true},
          }
        ),
        reportObject(
          'nodeChanged',
          'BUTTON',
          'btn-in-transition-parent',
          'BUTTON',
          url,
          undefined,
          'child of transition',
          {
            elementLocator: {type: 'id', element: 'btn-in-transition-parent'},
            interactable: {visible: true, enabled: true, pointer: false},
          }
        ),
      ])
    );
  });
}

describe('Chrome Integration Test', () => {
  integrationTests(BROWSERNAME.CHROME, HTTPPORT, JSONPORT);
});

describe('Edge Integration Test', () => {
  integrationTests(BROWSERNAME.EDGE, HTTPPORT, JSONPORT);
});

describe('Firefox Integration Test', () => {
  integrationTests(BROWSERNAME.FIREFOX, HTTPPORT, JSONPORT);
});
