# KreepyKrawly 🕷️

A TypeScript web scraper using Puppeteer and Cheerio to extract data from web pages with configurable selectors and
pagination support.

## Features

- **Adaptive Browser Scraping**: Starts with headless mode, automatically switches to headful on failures
- **HTML Parsing**: Cheerio for fast server-side HTML manipulation
- **Configurable Selectors**: Environment-based element targeting
- **Pagination Support**: Scrape multiple pages sequentially
- **Browser Page Pooling**: Reuses browser pages and instances for optimal performance
- **Duplicate Detection**: Single-pass algorithm with comprehensive duplicate prevention
- **Spreadsheet Filtering**: Filter results against Excel spreadsheet data with GPG encryption support
- **Search Functionality**: Search through all output files and spreadsheet data with individual and combined word matching
- **Master File Management**: Maintains consolidated results across sessions
- **File Logging**: Automatic daily log files with timestamped entries
- **Enhanced Security**: SSRF protection, path traversal prevention, input sanitization
- **Retry Logic**: Configurable retry attempts with exponential backoff and circuit breaker
- **Error Handling**: Specific error messages and comprehensive error handling
- **Progress Management**: Resume interrupted scraping sessions from last completed page
- **Health Monitoring**: Browser health checks with automatic restart capability
- **Resource Monitoring**: Memory usage tracking with garbage collection triggers
- **Performance Metrics**: Detailed scraping statistics with ETA calculations
- **Adaptive Rate Limiting**: Dynamic request delays based on server response times
- **Concurrent Processing**: Configurable concurrent page processing with intelligent rate limiting
- **TypeScript**: Full type safety with modular architecture
- **CLI Support**: Can be installed and run as a command-line tool

## Prerequisites

- Node.js >= 18.0.0
- npm or yarn

## Installation

```bash
git clone <repository-url>
cd KreepyKrawly
npm install
```

## Configuration

The scraper uses a JSON configuration file to define multiple site configurations. Set the `CONFIG_PATH` environment variable to point to your configuration file.

```json
[
  {
    "crawl": true,
    "baseUrl": "https://example.com",
    "url": "https://example.com/page=",
    "element": "div.quote small.author",
    "tag": "text",
    "startPage": 1,
    "endPage": 10,
    "alphabet": false
  },
  {
    "crawl": true,
    "baseUrl": "https://example.com",
    "url": "https://example.com/multi-selector",
    "selectors": [
      { "element": "div.name", "tag": "text" },
      { "element": "img.avatar", "tag": "alt" }
    ],
    "startPage": 1,
    "endPage": 5,
    "alphabet": false
  },
  {
    "crawl": true,
    "baseUrl": "https://example.com",
    "url": "https://example.com/single-page",
    "element": "div.item h2",
    "tag": "text",
    "startPage": "",
    "endPage": "",
    "alphabet": false
  }
]
```

### Environment Variables

| Variable                         | Description                              | Default                     |
|----------------------------------|------------------------------------------|-----------------------------||
| `CONFIG_PATH`                    | Path to JSON configuration file          | **Required**                |
| `SPREADSHEET_FILE`               | Path to Excel file for filtering         | `""` (disabled)             |
| `SPREADSHEET_SHEET`              | Sheet index in Excel file               | `0`                         |
| `GPG_PASSPHRASE`                 | Passphrase for GPG decryption           | `""` (prompt if needed)     |
| `GPG_RECIPIENT`                  | GPG recipient for encryption             | `""` (uses default)         |
| `MASTER_PATH`                    | Path to master output file               | `assets/master.json`        |
| `OUTPUT_DIRECTORY`               | Directory for output files               | `""` (current dir)          |
| `MAX_RETRIES`                    | Maximum retry attempts per page          | `3`                         |
| `RETRY_DELAY_MILLISECONDS`       | Delay between retries                    | `2000`                      |
| `MAX_CONSECUTIVE_FAILURES`       | Max failures before circuit breaker      | `5`                         |
| `NAVIGATION_TIMEOUT_MILLISECONDS`| Page navigation timeout                  | `30000`                     |
| `REQUEST_DELAY_MILLISECONDS`     | Delay between requests                   | `1000`                      |
| `MAX_CONCURRENCY`                | Maximum concurrent page processing       | `2`                         |
| `PROXY_SERVER`                   | Proxy server configuration               | `""` (disabled)             |
| `USER_AGENT`                     | Custom browser user agent               | Chrome default              |
| `VIEWPORT_WIDTH`                 | Browser viewport width                   | `1366`                      |
| `VIEWPORT_HEIGHT`                | Browser viewport height                  | `768`                       |

### URL Placeholders

The scraper supports URL templates with placeholders:

- `*` - Replaced with page number
- `**` - Replaced with letter (alphabet mode)

Examples:

- `https://example.com/page=*` → `https://example.com/page=1`
- `https://example.com/authors/*/name/**` → `https://example.com/authors/1/name/a`

### Configuration Properties

| Property      | Description                              | Example                     |
|---------------|------------------------------------------|-----------------------------|
| `crawl`       | Enable/disable this configuration        | `true` or `false`           |
| `baseUrl`     | Base URL for referer header              | `https://example.com`       |
| `url`         | Page URL template with optional placeholders | `https://example.com/page=` or `https://example.com/authors/*/name/**` |
| `element`     | CSS selector for target elements (single selector mode) | `div.quote small.author` |
| `tag`         | HTML attribute to extract (single selector mode) | `alt` or `text` |
| `selectors`   | Array of selector objects (multi-selector mode) | `[{"element": "div.name", "tag": "text"}]` |
| `startPage`   | First page to scrape (optional)          | `1` or `""` for non-paginated |
| `endPage`     | Last page to scrape (optional)           | `10` or empty for infinite  |
| `alphabet`    | Enable alphabet mode (a-z iteration)     | `true` or `false`           |
| `startLetter` | Starting letter for alphabet mode        | `"a"`                       |
| `endLetter`   | Ending letter for alphabet mode          | `"z"`                       |

## Usage

### Development

```bash
npm run dev          # Clean, build, lint, typecheck and run
npm run watch        # Watch mode for development
```

### Production

```bash
npm run build       # Compile TypeScript
npm start           # Run compiled version
```

### CLI Installation

```bash
npm install -g .     # Install globally as CLI tool
kreepykrawly         # Run from anywhere
```

### Search Command

```bash
npm run search "Search Phrase"    # Search through output files and spreadsheet
```

### Duplicate Check Command

```bash
npm run duplicates               # Check for duplicates across all sources
```

### Other Commands

```bash
npm run clean        # Remove build files
npm run typecheck    # Type checking only
npm run lint         # Type checking (alias for typecheck)
npm run lint:fix     # Type checking with pretty formatting
npm run checklist    # Full validation: clean, build, lint, typecheck
npm test             # Run tests (placeholder)
```

## Output

The scraper generates a JSON file with the following structure:

```json
[
  {
    "page": 1,
    "names": [
      "First Item",
      "Second Item"
    ]
  },
  {
    "page": 2,
    "names": [
      "Third Item",
      "Fourth Item"
    ]
  }
]
```

## How It Works

### Service Initialization & Orchestration

1. **Initialize Services**: WebScraper orchestrator creates all specialized service instances
2. **Load Configuration**: ConfigLoader reads and validates site configurations from JSON file
3. **Setup Monitoring**: ResourceMonitor and BrowserHealthMonitor start system tracking
4. **Signal Handling**: ShutdownHandler sets up graceful termination listeners

### Site Processing Pipeline

5. **Progress Recovery**: ProgressManager checks for and resumes incomplete sessions
6. **Browser Management**: BrowserManager launches shared browser instance with health monitoring
7. **Mode Selection**: ScrapingModeProcessor handles alphabet or standard pagination modes
8. **Page Processing**: PageProcessor manages individual page scraping with retry logic and browser mode switching
9. **Concurrent Execution**: Configurable concurrent page processing with intelligent rate limiting

### Data Processing & Output

10. **HTML Extraction**: HtmlExtractor parses content using configurable selectors with validation
11. **Duplicate Processing**: DuplicateProcessor identifies and removes duplicate entries
12. **Spreadsheet Matching**: SpreadsheetMatcher filters results against Excel data with GPG support
13. **File Management**: FileManager handles all file operations with path validation
14. **Progress Tracking**: Periodic progress saves for session resumption capability
15. **Performance Metrics**: MetricsCollector gathers detailed scraping statistics with ETA calculations
16. **Graceful Shutdown**: ShutdownHandler ensures data preservation and proper resource cleanup

### Spreadsheet Matching Logic

- The script can filter out names that appear in a spreadsheet (e.g., `assets/spreadsheet.xlsx`).
- The spreadsheet and sheet index are set via the `SPREADSHEET_FILE` and `SPREADSHEET_SHEET` environment variables.
- **GPG Encryption Support**: Spreadsheets with `.gpg` extension are automatically decrypted using system GPG.
- Each cell may contain multiple alternative names separated by `/` (e.g., `Joel Zimmerman/Deadmau5`).
- All names are compared case-insensitively and with whitespace trimmed.
- If a match is found, that name is removed from the output.
- **Security**: Temporary decrypted files are automatically cleaned up and re-encrypted.

#### Example `.env` additions

```env
SPREADSHEET_FILE=assets/spreadsheet.xlsx
SPREADSHEET_SHEET=0
# For encrypted spreadsheets
GPG_PASSPHRASE=<your_secure_passphrase>
GPG_RECIPIENT=<your_email@domain.com>
```

## Security & Error Handling

### Security Features

- **Enhanced SSRF Protection**: Blocks private IPs with specific error messages
- **Comprehensive Path Validation**: Validates all file operations consistently
- **Complete Log Sanitization**: Sanitizes all logged data including info/success messages
- **Input Validation**: Validates URLs, file paths, and configuration data with NaN checks
- **Type Safety**: Eliminates unsafe type assertions for better code reliability

### Error Handling

- **Specific Error Messages**: Distinct messages for URL format, SSRF, and protocol errors
- **Retry Logic**: Configurable retry attempts with delays and circuit breaker for failed requests
- **Graceful Degradation**: Continues processing other pages if individual pages fail
- **Conditional Resource Cleanup**: Smart cleanup to avoid redundant operations
- **File Logging**: Daily log files with timestamped entries for debugging
- **Flag-Based Shutdown**: Prevents duplicate signal handling during graceful shutdown

## Pagination Modes

### Non-Paginated Mode

When `startPage` is an empty string (`""`), the scraper treats the site as non-paginated and processes the URL as-is without appending page numbers. This is useful for single-page sites or sites that don't use sequential pagination.

### Standard Mode

Scrapes sequential page numbers from `startPage` to `endPage`. If `endPage` is not set or empty, continues until a page returns 404 or fails to load.

### Alphabet Mode

When `alphabet: true`, iterates through letters a-z, scraping the specified page range for each letter. Useful for sites with alphabetical pagination.

## Search Functionality

KreepyKrawly includes a powerful search feature that allows you to search through all scraped data and spreadsheet entries.

### Usage

```bash
# Search for individual words OR combined phrase
npm run search "John Doe"  # Finds "John", "Doe", or "John Doe"

# Search for artist names with aliases
npm run search "Joel Deadmau5"  # Finds "Joel", "Deadmau5", or "Joel Deadmau5"

# Search works with partial matches
npm run search "Smith"  # Finds any name containing "Smith"

# Fuzzy matching handles typos/variations
npm run search "Jon"    # Finds "John" (80% similarity)
npm run search "Smth"   # Finds "Smith" (fuzzy match)
```

### Search Features

- **Multi-file Search**: Searches through all JSON files in the output directory
- **Spreadsheet Integration**: Searches through encrypted/unencrypted Excel spreadsheets
- **Individual & Combined Word Matching**: Searches for each word individually AND all words together
- **Enhanced Partial Matching**: Exact substring matching plus fuzzy search for typos/variations
- **Case-insensitive**: Matches regardless of case
- **Alternative Names**: Handles spreadsheet entries with multiple names separated by `/`
- **GPG Support**: Automatically decrypts and re-encrypts GPG-protected spreadsheets

### Search Results

The search displays:

- Matches found in each JSON file with file names (individual word matches and combined phrase matches)
- Matches found in the spreadsheet (including alternative names)
- Total count of matches across all sources

### Search Logic

When you search for multiple words like "Joel Deadmau5":

- **Individual matching**: Finds names containing "Joel" OR "Deadmau5"
- **Combined matching**: Finds names containing both "Joel" AND "Deadmau5"
- **Alternative names**: Handles spreadsheet entries like "Joel Zimmerman/Deadmau5"

### CLI Installation Search

```bash
# After global installation
kreepykrawly-search "Search Phrase"
```

## Duplicate Detection

KreepyKrawly includes comprehensive duplicate detection across all data sources.

### Usage

```bash
npm run duplicates  # Check for duplicates in output files and spreadsheet
```

### Duplicate Detection Features

- **Cross-file Detection**: Finds names that appear in multiple JSON output files
- **Internal File Detection**: Identifies duplicates within individual JSON files (marked as "internal")
- **Spreadsheet Integration**: Checks against encrypted/unencrypted Excel spreadsheets in assets directory
- **Alternative Names**: Handles spreadsheet entries with multiple names separated by `/`
- **GPG Support**: Automatically decrypts and re-encrypts GPG-protected spreadsheets
- **Secure Processing**: Uses existing validation and GPG services for safe file operations

### Duplicate Sources

The duplicate checker examines:

- All `.json` files in the output directory
- Excel files (`.xlsx` or `.xlsx.gpg`) in the assets directory
- Alternative names in spreadsheet cells (e.g., "Joel Zimmerman/Deadmau5")

### Output Format

```
Found 3 duplicates:
"John Smith" appears in: file1.json, file2.json
"Jane Doe" appears in: file3.json (internal)
"Artist Name" appears in: file1.json, spreadsheet
```

## Logging

The application automatically creates daily log files in the `logs/` directory:

- **File Format**: `scraper-YYYY-MM-DD.log`
- **Content**: All console output with ISO timestamps
- **Rotation**: New file created each day automatically
- **Dual Output**: Logs appear in both console and file

### Example Log Entry

```
2024-01-15T10:30:45.123Z ℹ️ [example.com] Fetching page 1...
2024-01-15T10:30:46.456Z ✅ Results saved to: 📄 example_names.json
```

## Project Structure

```
KreepyKrawly/
├── src/                 # TypeScript source code
│   ├── config/         # Configuration management
│   ├── services/       # Core business logic services
│   │   ├── browser-manager.ts          # Browser instance and page pooling
│   │   ├── browser-health-monitor.ts   # Browser health monitoring
│   │   ├── config-loader.ts           # Configuration loading and validation
│   │   ├── duplicate-processor.ts      # Duplicate detection and removal
│   │   ├── file-manager.ts            # File operations and validation
│   │   ├── gpg-service.ts             # GPG encryption/decryption
│   │   ├── html-extractor.ts          # HTML parsing and data extraction
│   │   ├── metrics-collector.ts       # Performance metrics and statistics
│   │   ├── page-processor.ts          # Individual page scraping with retry logic
│   │   ├── progress-manager.ts        # Session progress tracking
│   │   ├── rate-limiter.ts            # Adaptive request rate limiting
│   │   ├── resource-monitor.ts        # Memory usage monitoring
│   │   ├── scraping-mode-processor.ts # Alphabet and standard mode processing
│   │   ├── shutdown-handler.ts        # Graceful shutdown and signal management
│   │   └── spreadsheet-matcher.ts     # Excel filtering with GPG support
│   ├── types/          # TypeScript interfaces and type definitions
│   ├── utils/          # Utility functions and validators
│   └── scraper.ts      # Main application orchestrator
├── logs/               # Daily log files (auto-generated)
├── assets/             # Master data and spreadsheets
├── output/             # Scraped data output files
├── config/             # Site configuration files
├── .scraper-progress/  # Progress tracking files (auto-generated)
├── .env                # Environment variables
├── env.example         # Environment variables example
└── tsconfig.json       # TypeScript configuration
```

## Architecture

### Modular Design

- **Service Orchestration**: Main WebScraper class coordinates specialized services
- **Page Processing**: Dedicated PageProcessor handles individual page scraping with retry logic
- **Mode Processing**: ScrapingModeProcessor manages alphabet and standard scraping modes
- **Configuration Management**: ConfigLoader handles loading and validation of site configurations
- **Shutdown Management**: ShutdownHandler ensures graceful termination with data preservation
- **Browser Management**: Separate services for browser instances, health monitoring, and page pooling
- **Data Processing**: Specialized services for HTML extraction, duplicate detection, and spreadsheet matching
- **Resource Management**: Dedicated services for file operations, progress tracking, and memory monitoring
- **Type Safety**: Full TypeScript interfaces for all data structures
- **Error Boundaries**: Isolated error handling in each service layer

### Performance Optimizations

#### Service-Level Optimizations

- **Modular Architecture**: Specialized services reduce overhead and improve maintainability
- **Service Orchestration**: Efficient coordination between services minimizes redundant operations
- **Lazy Initialization**: Services initialized only when needed to reduce startup time

#### Browser & Network Optimizations

- **Browser Page Pooling**: PageProcessor reuses browser pages and instances across requests
- **Adaptive Rate Limiting**: RateLimiter provides dynamic delays based on server response times
- **Exponential Backoff**: PageProcessor implements intelligent retry delays that increase with each attempt
- **Health Monitoring**: BrowserHealthMonitor enables automatic browser restart on connection issues
- **Circuit Breaker Pattern**: Prevents resource waste on consistently failing operations

#### Data Processing Optimizations

- **Single-Pass Algorithms**: DuplicateProcessor uses optimized algorithms for memory efficiency
- **Concurrent Processing**: ScrapingModeProcessor handles configurable concurrent page processing
- **Progress Persistence**: ProgressManager enables resuming interrupted sessions without re-scraping
- **Configuration Caching**: ScraperConfigManager stores config objects to avoid repeated creation

#### System Resource Management

- **Memory Management**: ResourceMonitor provides automatic garbage collection triggers
- **Async File Operations**: FileManager uses non-blocking file I/O throughout the application
- **Conditional Resource Cleanup**: ShutdownHandler avoids redundant cleanup operations
- **Efficient String Operations**: Regex-based validation for better performance

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run `npm run typecheck` to verify
5. Ensure all new code includes proper JSDoc documentation
6. Submit a pull request

### Documentation Standards

- All classes must have class-level JSDoc with `@description`
- All public methods must have complete JSDoc with `@param`, `@returns`, `@throws`, and `@description`
- Use `@example` tags for complex functions
- Include security considerations in `@description` for validation functions
- Document error conditions with specific `@throws` information
- Service classes should document their role in the overall architecture
- Cross-service dependencies should be clearly documented in constructor JSDoc

## License

ISC

## Author

**Christiaan Venter**

- GitHub: [@codecventer](https://github.com/codecventer)
- Repository: [KreepyKrawly](https://github.com/codecventer/KreepyKrawly)
