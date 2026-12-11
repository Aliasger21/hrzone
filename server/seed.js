const User = require('./models/User');
const Course = require('./models/Course');
const Assessment = require('./models/Assessment');
const CodingAssignment = require('./models/CodingAssignment');
const SiteSetting = require('./models/SiteSetting');

const t = (title) => ({ title });

const SAMPLE_COURSES = [
  {
    title: 'Computer Basics for Juniors',
    icon: '🖱️',
    grades: 'Class 3 - 5',
    duration: '3 months',
    schedule: 'Mon / Wed / Fri, 4:00 PM',
    fee: '₹1,200 / month',
    feeAmount: 1200,
    isFree: false,
    description: 'A gentle first step into computers: parts of a computer, typing, drawing and safe internet habits.',
    modules: [
      { title: 'Know Your Computer', description: 'Hardware, software and how they work together', topics: [t('Parts of a computer'), t('Input and output devices'), t('Switching on and off safely')] },
      { title: 'Typing and Paint', description: 'Keyboard skills and creativity', topics: [t('Home row typing'), t('Drawing in Paint'), t('Saving and opening files')] },
      { title: 'Safe Internet', description: 'Being a smart digital citizen', topics: [t('What is the internet'), t('Staying safe online'), t('Good online manners')] },
    ],
  },
  {
    title: 'Computer Science Foundation',
    icon: '💻',
    grades: 'Class 6 - 8',
    duration: '4 months',
    schedule: 'Tue / Thu / Sat, 5:00 PM',
    fee: '₹1,500 / month',
    feeAmount: 1500,
    isFree: false,
    description: 'Covers the school computer syllabus: office tools, basic programming with Scratch and Python, and cyber safety.',
    modules: [
      { title: 'MS Office Essentials', description: 'Word, Excel and PowerPoint', topics: [t('Formatting documents in Word'), t('Formulas in Excel'), t('Making a presentation')] },
      { title: 'Logic with Scratch', description: 'Think like a programmer', topics: [t('Sprites and motion'), t('Loops and conditions'), t('Build a small game')] },
      { title: 'Intro to Python', description: 'Your first text based programs', topics: [t('Variables and data types'), t('Input and output'), t('If / else decisions'), t('Loops')] },
    ],
  },
  {
    title: 'Python for Class 9 - 10',
    icon: '🐍',
    grades: 'Class 9 - 10',
    duration: '5 months',
    schedule: 'Mon / Wed / Fri, 6:00 PM',
    fee: '₹1,800 / month',
    feeAmount: 1800,
    isFree: false,
    description: 'Board exam focused Python programming with plenty of practical questions and mock tests.',
    modules: [
      { title: 'Python Fundamentals', description: 'Syntax, operators and control flow', topics: [t('Data types and operators'), t('Conditional statements'), t('for and while loops')] },
      { title: 'Functions and Strings', description: 'Reusable code and text handling', topics: [t('Defining functions'), t('String methods'), t('Lists and tuples')] },
      { title: 'Board Exam Practice', description: 'Previous year style questions', topics: [t('Output prediction questions'), t('Program writing practice'), t('Mock paper')] },
    ],
  },
  {
    title: 'Computer Science (Class 11 - 12)',
    icon: '🎓',
    grades: 'Class 11 - 12',
    duration: '8 months',
    schedule: 'Tue / Thu / Sat, 7:00 AM',
    fee: '₹2,200 / month',
    feeAmount: 2200,
    isFree: false,
    description: 'Python, data structures and SQL as per the senior secondary computer science syllabus.',
    modules: [
      { title: 'Python Revision and Data Structures', description: 'Lists, dictionaries and stacks', topics: [t('Lists and dictionaries'), t('Stack implementation'), t('Functions and recursion')] },
      { title: 'File Handling', description: 'Text and binary files, CSV', topics: [t('Text files'), t('Binary files'), t('CSV files')] },
      { title: 'Databases and SQL', description: 'Relational databases and queries', topics: [t('Relational model'), t('SELECT queries'), t('Joins and aggregates')] },
    ],
  },
  {
    title: 'CBSE Information Technology (402)',
    icon: '🧑‍💻', board: 'CBSE', grades: 'Class 9 - 10', duration: '6 months',
    schedule: 'As per batch', fee: '₹1,800 / month', feeAmount: 1800, isFree: false,
    description: 'CBSE secondary skill-subject pathway for Information Technology (402), arranged by Class IX and Class X units for the 2026-27 session.',
    modules: [
      { title: 'Class IX: Employability Skills', description: 'Communication, self-management, ICT, entrepreneurship and green skills', topics: [t('Communication Skills-I'), t('Self-Management Skills-I'), t('ICT Skills-I'), t('Entrepreneurial Skills-I'), t('Green Skills-I')] },
      { title: 'Class IX: Introduction to IT-ITeS Industry', description: 'Understand IT and IT-enabled services', topics: [t('IT and ITeS fundamentals'), t('BPO and BPM industry in India'), t('Structure of the IT-BPM industry'), t('Applications of IT in education, business, healthcare and public services')] },
      { title: 'Class IX: Data Entry and Keyboarding Skills', description: 'Build accurate and ergonomic keyboarding habits', topics: [t('Keyboard keys and numeric keypad'), t('Home keys and finger placement'), t('Typing ergonomics'), t('Touch typing practice'), t('Typing speed and accuracy')] },
      { title: 'Class IX: Digital Documentation', description: 'Create and format documents with a word processor', topics: [t('Create, open and save documents'), t('Editing and text selection'), t('Text and paragraph formatting'), t('Tables, images and page layout'), t('Print options and mail merge')] },
      { title: 'Class IX: Electronic Spreadsheet', description: 'Organise data and perform calculations', topics: [t('Rows, columns, cells and ranges'), t('Formulas and cell references'), t('SUM, AVERAGE, MAX, MIN and COUNT'), t('Formatting cells and data'), t('Fill handle and charts')] },
      { title: 'Class IX: Digital Presentation', description: 'Create and deliver effective slide presentations', topics: [t('Presentation layouts and templates'), t('Slide views and slide management'), t('Text formatting and animation'), t('Tables, images and shapes'), t('Slide masters and transitions')] },
      { title: 'Class X: Employability Skills', description: 'Communication, self-management, ICT, entrepreneurship and green skills', topics: [t('Communication Skills-II'), t('Self-Management Skills-II'), t('ICT Skills-II'), t('Entrepreneurial Skills-II'), t('Green Skills-II')] },
      { title: 'Class X: Advanced Digital Documentation', description: 'Advanced document production using LibreOffice Writer', topics: [t('Styles and page formatting'), t('Advanced text and paragraph formatting'), t('Tables and images'), t('Headers, footers and page numbers'), t('Document review and printing')] },
      { title: 'Class X: Advanced Electronic Spreadsheet', description: 'Advanced spreadsheet operations using LibreOffice Calc', topics: [t('Spreadsheet formulas and functions'), t('Cell referencing'), t('Data formatting and fill handle'), t('Charts and data analysis')] },
      { title: 'Class X: Database Management System', description: 'Create and use databases with LibreOffice Base', topics: [t('Database concepts and tables'), t('Fields, records and data types'), t('Forms for data entry'), t('Queries and reports'), t('Practical database project')] },
      { title: 'Class X: Healthy, Safe and Secure Working Environment', description: 'Maintain safe and healthy digital work practices', topics: [t('Workplace health and safety'), t('Ergonomics and posture'), t('Electrical and fire safety'), t('Computer and data security'), t('Safe and secure work environment')] },
    ],
  },
  {
    title: 'CBSE Computer Science (083)',
    icon: '⌨️', board: 'CBSE', grades: 'Class 11 - 12', duration: '8 months',
    schedule: 'As per batch', fee: '₹2,200 / month', feeAmount: 2200, isFree: false,
    description: 'CBSE Computer Science (083) pathway structured around the 2026-27 Class XI and XII curriculum: Python, systems, society and ethics, file handling, stacks, networks and databases.',
    modules: [
      { title: 'Class XI: Computer Systems and Organisation', description: 'Understand computer architecture and core system concepts', topics: [t('Computer system, hardware and software'), t('Input, output, CPU and memory'), t('Operating system functions'), t('Boolean logic and truth tables'), t('Number systems and conversions'), t('ASCII, ISCII and Unicode encoding')] },
      { title: 'Class XI: Computational Thinking and Python', description: 'Problem solving and foundational Python programming', topics: [t('Problem-solving steps, algorithms and flowcharts'), t('Python tokens, variables and data types'), t('Operators, expressions and input/output'), t('Conditional and iterative statements'), t('Strings and string operations'), t('Lists, tuples and dictionaries'), t('Python modules: math, random and statistics')] },
      { title: 'Class XI: Society, Law and Ethics', description: 'Responsible and safe use of technology', topics: [t('Digital footprints and netiquette'), t('Intellectual property and open-source licensing'), t('Cybercrime and cyber safety'), t('Malware and data protection'), t('IT Act and technology in society'), t('E-waste management')] },
      { title: 'Class XII: Functions and Exception Handling', description: 'Reusable code and robust programs', topics: [t('Built-in, module and user-defined functions'), t('Arguments, parameters and return values'), t('Scope and flow of execution'), t('try, except and finally')] },
      { title: 'Class XII: File Handling and Data Structures', description: 'Store data and implement basic structures', topics: [t('Text file handling and file modes'), t('Binary files and pickle'), t('CSV file handling'), t('Stack operations: push and pop'), t('Implementing a stack using a list')] },
      { title: 'Class XII: Computer Networks', description: 'Networking concepts and internet services', topics: [t('Network evolution and data communication'), t('Bandwidth, data transfer rate and IP address'), t('Wired and wireless transmission media'), t('Network devices and topologies'), t('Network types and protocols'), t('WWW, URL, web browsers and hosting')] },
      { title: 'Class XII: Database Management and SQL', description: 'Relational databases and Python-SQL connectivity', topics: [t('Relational model, attributes, tuples and keys'), t('DDL and DML commands'), t('CREATE, ALTER, DROP and DESCRIBE'), t('INSERT, UPDATE, DELETE and SELECT'), t('Filtering, sorting and aggregate functions'), t('GROUP BY, HAVING and joins'), t('Python connectivity with SQL databases')] },
    ],
  },
  {
    title: 'CBSE Informatics Practices (065)',
    icon: '📊', board: 'CBSE', grades: 'Class 11 - 12', duration: '8 months',
    schedule: 'As per batch', fee: '₹2,200 / month', feeAmount: 2200, isFree: false,
    description: 'CBSE Informatics Practices (065) pathway structured around the 2026-27 Class XI and XII curriculum: Python, SQL, Pandas, data visualisation, networks and societal impacts.',
    modules: [
      { title: 'Class XI: Computer System', description: 'Computer fundamentals and system components', topics: [t('Computer and computing fundamentals'), t('Computer components and interconnections'), t('Input and output devices'), t('Memory units and types'), t('System and application software')] },
      { title: 'Class XI: Introduction to Python', description: 'Python programming fundamentals and collections', topics: [t('Python execution modes and program structure'), t('Variables, operators and data types'), t('Input, output and type conversion'), t('Conditional statements and loops'), t('Lists and list operations'), t('Dictionaries and dictionary operations'), t('Introduction to NumPy arrays')] },
      { title: 'Class XI: Database Concepts and SQL', description: 'Relational databases and MySQL basics', topics: [t('Database concepts and DBMS'), t('Relational model and keys'), t('DDL, DQL and DML'), t('CREATE DATABASE and CREATE TABLE'), t('SELECT, WHERE and filtering'), t('INSERT, UPDATE and DELETE')] },
      { title: 'Class XI: Emerging Trends', description: 'Explore current areas of information technology', topics: [t('Artificial intelligence and machine learning'), t('Natural language processing'), t('AR, VR and robotics'), t('Big data and Internet of Things'), t('Cloud computing and blockchain')] },
      { title: 'Class XII: Data Handling and Visualisation', description: 'Analyse data with Pandas and visualise results', topics: [t('Pandas Series and DataFrames'), t('Creating and manipulating Series'), t('DataFrame operations and selection'), t('Data cleaning and handling'), t('Data visualisation with Matplotlib')] },
      { title: 'Class XII: Database Query using SQL', description: 'Advanced queries and Python database integration', topics: [t('SQL aggregate functions'), t('GROUP BY and HAVING'), t('Joins and relational queries'), t('Importing and exporting data between SQL and Pandas')] },
      { title: 'Class XII: Computer Networks', description: 'Networking and internet fundamentals', topics: [t('Network types and topologies'), t('Communication devices and protocols'), t('Internet services and web concepts'), t('Network security basics')] },
      { title: 'Class XII: Societal Impacts', description: 'Digital responsibility and safe technology use', topics: [t('Digital footprints and digital society'), t('Intellectual property and licensing'), t('Cyber safety and security'), t('Technology and accessibility'), t('Responsible use of digital platforms')] },
    ],
  },
];

async function seedAll() {
  // 1. Super admin
  if (!(await User.findOne({ role: 'superadmin' }))) {
    const adminEmail = String(process.env.SUPER_ADMIN_EMAIL || 'admin@hrzone.com').toLowerCase().trim();
    const existing = await User.findOne({ email: adminEmail });
    if (existing) {
      existing.role = 'superadmin';
      existing.staffRole = null;
      existing.active = true;
      await existing.save();
      console.log('Existing account promoted to Super admin:', adminEmail);
    } else {
      await User.create({
        name: process.env.SUPER_ADMIN_NAME || 'HR Zone Admin',
        email: adminEmail,
        password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@12345',
        role: 'superadmin',
      });
      console.log('Super admin created:', adminEmail);
    }
  }

  // 2. Home page content
  if (!(await SiteSetting.findOne({ key: 'main' }))) {
    await SiteSetting.create({ key: 'main' });
  }

  // 3. Sample catalogue is added by title, so existing v2 databases receive new courses too.
  if (process.env.SEED_SAMPLE_DATA !== 'false') {
    for (const sample of SAMPLE_COURSES) {
      if (!(await Course.findOne({ title: sample.title }))) await Course.create(sample);
    }
    const byTitle = async (title) => Course.findOne({ title });
    const tests = [
      { courseTitle: 'Computer Science Foundation', moduleIndex: 0, title: 'Computer Foundations - Quick Test', description: 'Check your understanding of office productivity tools.', questions: [
        ['Which application is best suited to writing a formatted report?', ['Spreadsheet', 'Word processor', 'Presentation tool', 'Calculator'], 1],
        ['Which symbol normally begins a spreadsheet formula?', ['#', '@', '=', '$'], 2],
        ['Which application is designed to create slide presentations?', ['PowerPoint', 'Notepad', 'Calculator', 'Paint'], 0],
      ]},
      { courseTitle: 'Python for Class 9 - 10', moduleIndex: 0, title: 'Python Fundamentals - Assessment', description: 'Variables, data types and control flow.', questions: [
        ['Which keyword defines a function in Python?', ['func', 'define', 'def', 'function'], 2],
        ['Which data type stores True or False?', ['int', 'bool', 'str', 'list'], 1],
        ['Which statement selects between conditions?', ['if', 'repeat', 'switcher', 'select'], 0],
      ]},
      { courseTitle: 'Computer Science (Class 11 - 12)', moduleIndex: 2, title: 'SQL and Database Basics - Assessment', description: 'Test your understanding of relational databases and SQL.', questions: [
        ['Which SQL command retrieves records?', ['GET', 'SELECT', 'OPEN', 'FETCH ALL'], 1],
        ['Which clause filters rows?', ['ORDER BY', 'GROUP BY', 'WHERE', 'VALUES'], 2],
        ['Which key uniquely identifies a row in a table?', ['Foreign key', 'Primary key', 'Index only', 'Duplicate key'], 1],
      ]},
      { courseTitle: 'CBSE Information Technology (402)', moduleIndex: 3, title: 'CBSE IT 402 - Digital Documentation', description: 'A short practice test for digital documentation fundamentals.', questions: [
        ['Which feature applies a consistent set of formatting choices?', ['Theme/style', 'Recycle bin', 'Task manager', 'Firewall'], 0],
        ['Which layout element repeats information at the bottom of pages?', ['Header', 'Footer', 'Sidebar', 'Caption'], 1],
        ['Which practice improves document accessibility?', ['Use meaningful headings', 'Use only images of text', 'Remove all structure', 'Use tiny fonts'], 0],
      ]},
      { courseTitle: 'CBSE Computer Science (083)', moduleIndex: 6, title: 'CBSE CS 083 - SQL Practice', description: 'Introductory SQL queries and relational database concepts.', questions: [
        ['Which command adds a new row to a table?', ['INSERT', 'ALTER', 'UPDATE TABLE', 'CREATE ROW'], 0],
        ['Which clause sorts a query result?', ['WHERE', 'ORDER BY', 'HAVING', 'VALUES'], 1],
        ['What does a primary key ensure?', ['Rows are uniquely identified', 'All values are text', 'Tables cannot be joined', 'Every value is repeated'], 0],
      ]},
      { courseTitle: 'CBSE Informatics Practices (065)', moduleIndex: 2, title: 'CBSE IP 065 - SQL Essentials', description: 'Practice basic SQL statements and concepts.', questions: [
        ['Which aggregate function counts rows?', ['SUM()', 'COUNT()', 'ROUND()', 'ORDER()'], 1],
        ['Which clause groups rows with common values?', ['GROUP BY', 'ORDER BY', 'WHERE', 'LIMIT'], 0],
        ['Which SQL statement changes existing row values?', ['INSERT', 'UPDATE', 'CREATE', 'SELECT'], 1],
      ]},
    ];
    for (const test of tests) {
      if (await Assessment.findOne({ title: test.title })) continue;
      const course = await byTitle(test.courseTitle);
      if (!course) continue;
      await Assessment.create({
        title: test.title, description: test.description, course: course._id,
        module: course.modules[test.moduleIndex]?._id || null,
        unlockProgress: 0, durationMins: 10, passPercent: 50, published: true,
        questions: test.questions.map(([text, options, correctIndex]) => ({ text, options, correctIndex, marks: 1 })),
      });
    }

    const codingTasks = [
      {
        courseTitle: 'Python for Class 9 - 10',
        title: 'Add Two Numbers',
        language: 'python',
        difficulty: 'easy',
        description: 'Read two integers from standard input and print their sum.',
        starterCode: 'a, b = map(int, input().split())\nprint(a + b)\n',
        examples: [{ input: '3 5', output: '8', explanation: '3 + 5 equals 8.' }],
        testCases: [
          { input: '3 5', expectedOutput: '8', hidden: false, marks: 10 },
          { input: '-2 7', expectedOutput: '5', hidden: false, marks: 10 },
          { input: '0 0', expectedOutput: '0', hidden: true, marks: 10 },
        ],
      },
      {
        courseTitle: 'Computer Science Foundation',
        title: 'Even or Odd',
        language: 'c',
        difficulty: 'easy',
        description: 'Read an integer and determine whether it is even or odd. Print exactly Even or Odd.',
        starterCode: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n\n    // Write your solution here\n\n    return 0;\n}\n',
        examples: [{ input: '7', output: 'Odd', explanation: '7 is not divisible by 2.' }],
        testCases: [
          { input: '7', expectedOutput: 'Odd', hidden: false, marks: 10 },
          { input: '12', expectedOutput: 'Even', hidden: false, marks: 10 },
          { input: '0', expectedOutput: 'Even', hidden: true, marks: 10 },
        ],
      },
      {
        courseTitle: 'Computer Science (Class 11 - 12)',
        title: 'Largest of Three Numbers',
        language: 'cpp',
        difficulty: 'easy',
        description: 'Read three integers and print the largest value.',
        starterCode: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b, c;\n    cin >> a >> b >> c;\n\n    // Write your solution here\n\n    return 0;\n}\n',
        examples: [{ input: '12 45 23', output: '45', explanation: '45 is the greatest among 12, 45, and 23.' }],
        testCases: [
          { input: '12 45 23', expectedOutput: '45', hidden: false, marks: 10 },
          { input: '-5 -2 -9', expectedOutput: '-2', hidden: false, marks: 10 },
          { input: '8 8 3', expectedOutput: '8', hidden: true, marks: 10 },
        ],
      },
      {
        courseTitle: 'Computer Science (Class 11 - 12)',
        title: 'Count the Vowels',
        language: 'javascript',
        difficulty: 'easy',
        description: 'Read a line of text and print the number of vowels (a, e, i, o, u). Treat uppercase and lowercase letters equally.',
        starterCode: 'const text = input().toLowerCase();\nconst count = [...text].filter(ch => "aeiou".includes(ch)).length;\nconsole.log(count);\n',
        examples: [{ input: 'education', output: '5', explanation: 'e, u, a, i, o are 5 vowels.' }],
        testCases: [
          { input: 'education', expectedOutput: '5', hidden: false, marks: 10 },
          { input: 'SKY', expectedOutput: '0', hidden: false, marks: 10 },
          { input: 'Hello World', expectedOutput: '3', hidden: true, marks: 10 },
        ],
      },
      {
        courseTitle: 'CBSE Computer Science (083)',
        title: 'Factorial of a Number',
        language: 'java',
        difficulty: 'medium',
        description: 'Read a non-negative integer N and print its factorial.',
        starterCode: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n\n        // Write your solution here\n\n        sc.close();\n    }\n}\n',
        examples: [{ input: '5', output: '120', explanation: '5! = 5 * 4 * 3 * 2 * 1 = 120.' }],
        testCases: [
          { input: '5', expectedOutput: '120', hidden: false, marks: 10 },
          { input: '0', expectedOutput: '1', hidden: false, marks: 10 },
          { input: '7', expectedOutput: '5040', hidden: true, marks: 10 },
        ],
      },
    ];

    for (const item of codingTasks) {
      const course = await byTitle(item.courseTitle);
      if (!course) continue;
      if (await CodingAssignment.findOne({ title: item.title, course: course._id })) continue;
      await CodingAssignment.create({
        title: item.title,
        description: item.description,
        course: course._id,
        language: item.language,
        difficulty: item.difficulty,
        starterCode: item.starterCode,
        examples: item.examples,
        testCases: item.testCases,
        published: true,
      });
    }
    console.log('Sample courses, assessments, and coding assignments ensured');
  }
}

module.exports = { seedAll };
